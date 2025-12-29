#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { NetworkStack } from '../lib/network-stack';
import { DatabaseStack } from '../lib/database-stack';
import { ApiStack } from '../lib/api-stack';
import { SimulationStack } from '../lib/simulation-stack';

const app = new cdk.App();

// Get environment configuration
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT || process.env.AWS_ACCOUNT_ID,
  region: process.env.CDK_DEFAULT_REGION || process.env.AWS_REGION || 'us-east-1',
};

const environment = app.node.tryGetContext('environment') || 'dev';
const prefix = `binelek-${environment}`;

// Network Stack - VPC, Subnets, Security Groups
const networkStack = new NetworkStack(app, `${prefix}-network`, {
  env,
  description: 'Binelek Network Infrastructure',
  tags: {
    Environment: environment,
    Project: 'Binelek',
    ManagedBy: 'CDK',
  },
});

// Database Stack - RDS PostgreSQL, ElastiCache Redis, Secrets
const databaseStack = new DatabaseStack(app, `${prefix}-database`, {
  env,
  vpc: networkStack.vpc,
  securityGroup: networkStack.databaseSecurityGroup,
  description: 'Binelek Database Infrastructure',
  tags: {
    Environment: environment,
    Project: 'Binelek',
    ManagedBy: 'CDK',
  },
});
databaseStack.addDependency(networkStack);

// API Stack - ECS Fargate, ALB, API Gateway
const apiStack = new ApiStack(app, `${prefix}-api`, {
  env,
  vpc: networkStack.vpc,
  ecsSecurityGroup: networkStack.ecsSecurityGroup,
  albSecurityGroup: networkStack.albSecurityGroup,
  databaseSecret: databaseStack.databaseSecret,
  databaseEndpoint: databaseStack.databaseEndpoint,
  description: 'Binelek API Infrastructure',
  tags: {
    Environment: environment,
    Project: 'Binelek',
    ManagedBy: 'CDK',
  },
});
apiStack.addDependency(databaseStack);

// Simulation Stack - ECS for RootStar physics engine
const simulationStack = new SimulationStack(app, `${prefix}-simulation`, {
  env,
  vpc: networkStack.vpc,
  ecsSecurityGroup: networkStack.ecsSecurityGroup,
  cluster: apiStack.cluster,
  description: 'Binelek Simulation Infrastructure (RootStar, OPRS, Vacuum)',
  tags: {
    Environment: environment,
    Project: 'Binelek',
    ManagedBy: 'CDK',
  },
});
simulationStack.addDependency(apiStack);

app.synth();
