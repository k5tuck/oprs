/**
 * PDF Storage Service
 * Handles downloading, storing, and retrieving PDFs from MinIO
 */

import { Client } from 'minio';

const MINIO_ENDPOINT = process.env.MINIO_ENDPOINT || 'localhost';
const MINIO_PORT = parseInt(process.env.MINIO_PORT || '9000');
const MINIO_ACCESS_KEY = process.env.MINIO_ACCESS_KEY || 'minioadmin';
const MINIO_SECRET_KEY = process.env.MINIO_SECRET_KEY || 'minioadmin';
const MINIO_BUCKET = process.env.MINIO_BUCKET || 'oprs-papers';
const MINIO_USE_SSL = process.env.MINIO_USE_SSL === 'true';

// Initialize MinIO client
const minioClient = new Client({
  endPoint: MINIO_ENDPOINT,
  port: MINIO_PORT,
  useSSL: MINIO_USE_SSL,
  accessKey: MINIO_ACCESS_KEY,
  secretKey: MINIO_SECRET_KEY,
});

// Ensure bucket exists
async function ensureBucket(): Promise<void> {
  try {
    const exists = await minioClient.bucketExists(MINIO_BUCKET);
    if (!exists) {
      await minioClient.makeBucket(MINIO_BUCKET);
      console.log(`Created MinIO bucket: ${MINIO_BUCKET}`);

      // Set bucket policy for read access
      const policy = {
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { AWS: ['*'] },
            Action: ['s3:GetObject'],
            Resource: [`arn:aws:s3:::${MINIO_BUCKET}/*`],
          },
        ],
      };
      await minioClient.setBucketPolicy(MINIO_BUCKET, JSON.stringify(policy));
    }
  } catch (error) {
    console.error('Failed to ensure bucket:', error);
    throw error;
  }
}

// Download PDF from URL and store in MinIO
export async function downloadAndStorePdf(
  pdfUrl: string,
  paperId: string,
  title: string
): Promise<string> {
  await ensureBucket();

  console.log(`Downloading PDF for paper: ${title}`);

  // Download the PDF
  const response = await fetch(pdfUrl, {
    headers: {
      'User-Agent': 'OPRS-Research-Platform/1.0',
      'Accept': 'application/pdf',
    },
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`Failed to download PDF: ${response.status} ${response.statusText}`);
  }

  const contentType = response.headers.get('content-type');
  if (!contentType?.includes('pdf') && !contentType?.includes('octet-stream')) {
    // Some servers don't set correct content-type, try anyway
    console.warn(`Unexpected content-type: ${contentType}, attempting anyway`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.length < 1000) {
    throw new Error('Downloaded file too small, likely not a valid PDF');
  }

  // Verify it's a PDF (check magic bytes)
  const pdfHeader = buffer.slice(0, 5).toString();
  if (!pdfHeader.startsWith('%PDF-')) {
    throw new Error('Downloaded file is not a valid PDF');
  }

  // Store in MinIO
  const objectName = `papers/${paperId}.pdf`;

  await minioClient.putObject(MINIO_BUCKET, objectName, buffer, buffer.length, {
    'Content-Type': 'application/pdf',
    'X-Paper-Id': paperId,
    'X-Paper-Title': encodeURIComponent(title.slice(0, 200)),
  });

  console.log(`Stored PDF: ${objectName} (${buffer.length} bytes)`);

  return objectName;
}

// Get presigned URL for PDF access
export async function getPdfUrl(paperId: string, expirySeconds = 3600): Promise<string> {
  await ensureBucket();

  const objectName = `papers/${paperId}.pdf`;

  // Check if file exists
  try {
    await minioClient.statObject(MINIO_BUCKET, objectName);
  } catch (error: any) {
    if (error.code === 'NotFound') {
      throw new Error('PDF not found');
    }
    throw error;
  }

  // Generate presigned URL
  const url = await minioClient.presignedGetObject(MINIO_BUCKET, objectName, expirySeconds);

  return url;
}

// Delete PDF from storage
export async function deletePdf(paperId: string): Promise<void> {
  await ensureBucket();

  const objectName = `papers/${paperId}.pdf`;

  try {
    await minioClient.removeObject(MINIO_BUCKET, objectName);
    console.log(`Deleted PDF: ${objectName}`);
  } catch (error: any) {
    if (error.code === 'NotFound') {
      // Already deleted, ignore
      return;
    }
    throw error;
  }
}

// Check if PDF exists
export async function pdfExists(paperId: string): Promise<boolean> {
  await ensureBucket();

  const objectName = `papers/${paperId}.pdf`;

  try {
    await minioClient.statObject(MINIO_BUCKET, objectName);
    return true;
  } catch {
    return false;
  }
}

// Get PDF metadata
export async function getPdfMetadata(paperId: string): Promise<{
  size: number;
  lastModified: Date;
  contentType: string;
} | null> {
  await ensureBucket();

  const objectName = `papers/${paperId}.pdf`;

  try {
    const stat = await minioClient.statObject(MINIO_BUCKET, objectName);
    return {
      size: stat.size,
      lastModified: stat.lastModified,
      contentType: stat.metaData?.['content-type'] || 'application/pdf',
    };
  } catch {
    return null;
  }
}

// List all stored PDFs
export async function listStoredPdfs(): Promise<Array<{
  paperId: string;
  size: number;
  lastModified: Date;
}>> {
  await ensureBucket();

  const pdfs: Array<{ paperId: string; size: number; lastModified: Date }> = [];

  const stream = minioClient.listObjects(MINIO_BUCKET, 'papers/', true);

  return new Promise((resolve, reject) => {
    stream.on('data', (obj) => {
      if (obj.name && obj.name.endsWith('.pdf')) {
        const paperId = obj.name.replace('papers/', '').replace('.pdf', '');
        pdfs.push({
          paperId,
          size: obj.size ?? 0,
          lastModified: obj.lastModified ?? new Date(),
        });
      }
    });

    stream.on('error', reject);
    stream.on('end', () => resolve(pdfs));
  });
}

// Get storage statistics
export async function getStorageStats(): Promise<{
  totalPdfs: number;
  totalSizeBytes: number;
  totalSizeMB: number;
}> {
  const pdfs = await listStoredPdfs();

  const totalSizeBytes = pdfs.reduce((sum, pdf) => sum + pdf.size, 0);

  return {
    totalPdfs: pdfs.length,
    totalSizeBytes,
    totalSizeMB: Math.round((totalSizeBytes / (1024 * 1024)) * 100) / 100,
  };
}

// Stream PDF directly (for proxying)
export async function streamPdf(paperId: string): Promise<NodeJS.ReadableStream> {
  await ensureBucket();

  const objectName = `papers/${paperId}.pdf`;

  return minioClient.getObject(MINIO_BUCKET, objectName);
}

export default {
  downloadAndStorePdf,
  getPdfUrl,
  deletePdf,
  pdfExists,
  getPdfMetadata,
  listStoredPdfs,
  getStorageStats,
  streamPdf,
};
