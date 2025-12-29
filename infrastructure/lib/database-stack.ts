import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as elasticache from 'aws-cdk-lib/aws-elasticache';
import { Construct } from 'constructs';

export interface DatabaseStackProps extends cdk.StackProps {
  vpc: ec2.Vpc;
  securityGroup: ec2.SecurityGroup;
}

export class DatabaseStack extends cdk.Stack {
  public readonly databaseSecret: secretsmanager.Secret;
  public readonly databaseEndpoint: string;
  public readonly redisEndpoint: string;

  constructor(scope: Construct, id: string, props: DatabaseStackProps) {
    super(scope, id, props);

    // Database credentials secret
    this.databaseSecret = new secretsmanager.Secret(this, 'DatabaseSecret', {
      secretName: 'binelek/database/credentials',
      description: 'Binelek PostgreSQL database credentials',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({
          username: 'binelek_admin',
        }),
        generateStringKey: 'password',
        excludePunctuation: true,
        passwordLength: 32,
      },
    });

    // Subnet group for RDS
    const dbSubnetGroup = new rds.SubnetGroup(this, 'DatabaseSubnetGroup', {
      vpc: props.vpc,
      description: 'Subnet group for Binelek databases',
      vpcSubnets: {
        subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
      },
    });

    // RDS PostgreSQL instance
    const database = new rds.DatabaseInstance(this, 'PostgresDatabase', {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16,
      }),
      instanceType: ec2.InstanceType.of(
        ec2.InstanceClass.T3,
        ec2.InstanceSize.MEDIUM
      ),
      vpc: props.vpc,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
      },
      subnetGroup: dbSubnetGroup,
      securityGroups: [props.securityGroup],
      credentials: rds.Credentials.fromSecret(this.databaseSecret),
      databaseName: 'binelek',
      multiAz: false, // Set to true for production
      allocatedStorage: 50,
      maxAllocatedStorage: 200,
      storageType: rds.StorageType.GP3,
      storageEncrypted: true,
      backupRetention: cdk.Duration.days(7),
      deletionProtection: false, // Set to true for production
      removalPolicy: cdk.RemovalPolicy.DESTROY, // Change for production
      enablePerformanceInsights: true,
      performanceInsightRetention: rds.PerformanceInsightRetention.DEFAULT,
      cloudwatchLogsExports: ['postgresql'],
      parameterGroup: new rds.ParameterGroup(this, 'PostgresParameterGroup', {
        engine: rds.DatabaseInstanceEngine.postgres({
          version: rds.PostgresEngineVersion.VER_16,
        }),
        parameters: {
          'log_statement': 'ddl',
          'log_min_duration_statement': '1000',
          'shared_preload_libraries': 'pg_stat_statements',
        },
      }),
    });

    this.databaseEndpoint = database.dbInstanceEndpointAddress;

    // ElastiCache Redis subnet group
    const cacheSubnetGroup = new elasticache.CfnSubnetGroup(
      this,
      'CacheSubnetGroup',
      {
        description: 'Subnet group for Binelek ElastiCache',
        subnetIds: props.vpc.isolatedSubnets.map((subnet) => subnet.subnetId),
        cacheSubnetGroupName: 'binelek-cache-subnet-group',
      }
    );

    // ElastiCache Redis cluster
    const redisCluster = new elasticache.CfnCacheCluster(this, 'RedisCluster', {
      engine: 'redis',
      cacheNodeType: 'cache.t3.micro',
      numCacheNodes: 1,
      clusterName: 'binelek-redis',
      vpcSecurityGroupIds: [props.securityGroup.securityGroupId],
      cacheSubnetGroupName: cacheSubnetGroup.cacheSubnetGroupName,
      engineVersion: '7.0',
      port: 6379,
      autoMinorVersionUpgrade: true,
    });

    redisCluster.addDependency(cacheSubnetGroup);

    this.redisEndpoint = redisCluster.attrRedisEndpointAddress;

    // JWT Secret
    new secretsmanager.Secret(this, 'JwtSecret', {
      secretName: 'binelek/api/jwt-secret',
      description: 'JWT signing secret for Binelek API',
      generateSecretString: {
        excludePunctuation: false,
        passwordLength: 64,
      },
    });

    // Neo4j credentials secret (for external Neo4j Aura or self-managed)
    new secretsmanager.Secret(this, 'Neo4jSecret', {
      secretName: 'binelek/neo4j/credentials',
      description: 'Neo4j database credentials',
      secretStringTemplate: JSON.stringify({
        uri: 'bolt://neo4j:7687',
        username: 'neo4j',
      }),
      generateStringKey: 'password',
    });

    // Qdrant API key (for managed Qdrant Cloud or self-managed)
    new secretsmanager.Secret(this, 'QdrantSecret', {
      secretName: 'binelek/qdrant/api-key',
      description: 'Qdrant vector database API key',
      generateSecretString: {
        excludePunctuation: true,
        passwordLength: 32,
      },
    });

    // Outputs
    new cdk.CfnOutput(this, 'DatabaseEndpoint', {
      value: this.databaseEndpoint,
      description: 'PostgreSQL database endpoint',
      exportName: 'BinelekDatabaseEndpoint',
    });

    new cdk.CfnOutput(this, 'RedisEndpoint', {
      value: this.redisEndpoint || 'pending',
      description: 'Redis cache endpoint',
      exportName: 'BinelekRedisEndpoint',
    });

    new cdk.CfnOutput(this, 'DatabaseSecretArn', {
      value: this.databaseSecret.secretArn,
      description: 'Database credentials secret ARN',
      exportName: 'BinelekDatabaseSecretArn',
    });
  }
}
