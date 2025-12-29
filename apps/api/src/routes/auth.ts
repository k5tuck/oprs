import { Hono } from 'hono';
import { sign, verify } from 'hono/jwt';
import { db, schema } from '@oprs/database';
import { eq, and, gt } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { JWT_SECRET } from '../config';
import { sendPasswordResetEmail, sendWelcomeEmail } from '../services/email-service';

export const authRoutes = new Hono();

// Login
authRoutes.post('/login', async (c) => {
  try {
    const { email, password } = await c.req.json<{ email: string; password: string }>();

    if (!email || !password) {
      return c.json(
        { success: false, error: { code: 'MISSING_FIELDS', message: 'Email and password required' } },
        400
      );
    }

    const users = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
    const user = users[0];

    if (!user) {
      return c.json(
        { success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
        401
      );
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      return c.json(
        { success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
        401
      );
    }

    const token = await sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7 days
      },
      JWT_SECRET
    );

    return c.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          created_at: user.createdAt.toISOString(),
        },
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return c.json(
      { success: false, error: { code: 'LOGIN_FAILED', message: 'Login failed' } },
      500
    );
  }
});

// Signup
authRoutes.post('/signup', async (c) => {
  try {
    const { name, email, password } = await c.req.json<{
      name: string;
      email: string;
      password: string;
    }>();

    if (!name || !email || !password) {
      return c.json(
        { success: false, error: { code: 'MISSING_FIELDS', message: 'All fields are required' } },
        400
      );
    }

    if (password.length < 8) {
      return c.json(
        { success: false, error: { code: 'WEAK_PASSWORD', message: 'Password must be at least 8 characters' } },
        400
      );
    }

    // Check if user exists
    const existing = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
    if (existing.length > 0) {
      return c.json(
        { success: false, error: { code: 'EMAIL_EXISTS', message: 'Email already registered' } },
        409
      );
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const newUsers = await db
      .insert(schema.users)
      .values({
        name,
        email,
        passwordHash,
        role: 'researcher',
      })
      .returning();

    const user = newUsers[0];

    // Create default settings
    await db.insert(schema.userSettings).values({
      userId: user.id,
    });

    // Generate token
    const token = await sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
      },
      JWT_SECRET
    );

    // Send welcome email (non-blocking)
    sendWelcomeEmail(user.email, user.name).catch((err) => {
      console.error('Failed to send welcome email:', err);
    });

    return c.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          created_at: user.createdAt.toISOString(),
        },
      },
    });
  } catch (error) {
    console.error('Signup error:', error);
    console.error('Signup error stack:', error instanceof Error ? error.stack : 'No stack');
    return c.json(
      { success: false, error: { code: 'SIGNUP_FAILED', message: error instanceof Error ? error.message : 'Signup failed' } },
      500
    );
  }
});

// Request password reset
authRoutes.post('/forgot-password', async (c) => {
  try {
    const { email } = await c.req.json<{ email: string }>();

    if (!email) {
      return c.json(
        { success: false, error: { code: 'MISSING_EMAIL', message: 'Email is required' } },
        400
      );
    }

    // Find user
    const users = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
    const user = users[0];

    // Always return success to prevent email enumeration
    if (!user) {
      return c.json({
        success: true,
        data: { message: 'If an account exists with this email, a password reset link will be sent.' },
      });
    }

    // Generate secure token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    // Store token in database
    await db.insert(schema.passwordResetTokens).values({
      userId: user.id,
      token: resetToken,
      expiresAt,
    });

    // Send reset email
    const emailResult = await sendPasswordResetEmail(user.email, user.name, resetToken);
    if (!emailResult.success) {
      console.error('Failed to send reset email:', emailResult.error);
    }

    return c.json({
      success: true,
      data: { message: 'If an account exists with this email, a password reset link will be sent.' },
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return c.json(
      { success: false, error: { code: 'REQUEST_FAILED', message: 'Failed to process request' } },
      500
    );
  }
});

// Reset password with token
authRoutes.post('/reset-password', async (c) => {
  try {
    const { token, password } = await c.req.json<{ token: string; password: string }>();

    if (!token || !password) {
      return c.json(
        { success: false, error: { code: 'MISSING_FIELDS', message: 'Token and password are required' } },
        400
      );
    }

    if (password.length < 8) {
      return c.json(
        { success: false, error: { code: 'WEAK_PASSWORD', message: 'Password must be at least 8 characters' } },
        400
      );
    }

    // Find valid token
    const tokens = await db
      .select()
      .from(schema.passwordResetTokens)
      .where(
        and(
          eq(schema.passwordResetTokens.token, token),
          gt(schema.passwordResetTokens.expiresAt, new Date())
        )
      )
      .limit(1);

    const resetToken = tokens[0];

    if (!resetToken || resetToken.usedAt) {
      return c.json(
        { success: false, error: { code: 'INVALID_TOKEN', message: 'Invalid or expired reset link' } },
        400
      );
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(password, 10);

    // Update user password
    await db
      .update(schema.users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(schema.users.id, resetToken.userId));

    // Mark token as used
    await db
      .update(schema.passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(schema.passwordResetTokens.id, resetToken.id));

    return c.json({
      success: true,
      data: { message: 'Password reset successfully. You can now sign in with your new password.' },
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return c.json(
      { success: false, error: { code: 'RESET_FAILED', message: 'Failed to reset password' } },
      500
    );
  }
});

// Get profile (requires auth)
authRoutes.get('/profile', async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return c.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } },
        401
      );
    }

    const token = authHeader.slice(7);
    const payload = await verify(token, JWT_SECRET);
    const userId = payload.sub as string;

    const users = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
    const user = users[0];

    if (!user) {
      return c.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } },
        404
      );
    }

    return c.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        created_at: user.createdAt.toISOString(),
      },
    });
  } catch (error) {
    return c.json(
      { success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid token' } },
      401
    );
  }
});

// Update profile
authRoutes.put('/profile', async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return c.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } },
        401
      );
    }

    const token = authHeader.slice(7);
    const payload = await verify(token, JWT_SECRET);
    const userId = payload.sub as string;

    const { name, email, password } = await c.req.json<{
      name?: string;
      email?: string;
      password?: string;
    }>();

    const updates: Partial<typeof schema.users.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (name) updates.name = name;
    if (email) updates.email = email;
    if (password) updates.passwordHash = await bcrypt.hash(password, 10);

    const updated = await db
      .update(schema.users)
      .set(updates)
      .where(eq(schema.users.id, userId))
      .returning();

    const user = updated[0];

    return c.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        created_at: user.createdAt.toISOString(),
      },
    });
  } catch (error) {
    return c.json(
      { success: false, error: { code: 'UPDATE_FAILED', message: 'Profile update failed' } },
      500
    );
  }
});

export default authRoutes;
