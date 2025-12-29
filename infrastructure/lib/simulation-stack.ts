import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';

export interface SimulationStackProps extends cdk.StackProps {
  vpc: ec2.Vpc;
  ecsSecurityGroup: ec2.SecurityGroup;
  cluster: ecs.Cluster;
}

export class SimulationStack extends cdk.Stack {
  public readonly rootstarService: ecs.FargateService;

  constructor(scope: Construct, id: string, props: SimulationStackProps) {
    super(scope, id, props);

    // S3 Bucket for simulation data
    const simulationBucket = new s3.Bucket(this, 'SimulationBucket', {
      bucketName: `binelek-simulations-${this.account}`,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
      versioned: false,
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      lifecycleRules: [
        {
          expiration: cdk.Duration.days(90),
          prefix: 'temp/',
        },
      ],
    });

    // SQS Queue for simulation jobs
    const simulationQueue = new sqs.Queue(this, 'SimulationQueue', {
      queueName: 'binelek-simulation-jobs',
      visibilityTimeout: cdk.Duration.minutes(15),
      retentionPeriod: cdk.Duration.days(7),
      deadLetterQueue: {
        queue: new sqs.Queue(this, 'SimulationDLQ', {
          queueName: 'binelek-simulation-jobs-dlq',
          retentionPeriod: cdk.Duration.days(14),
        }),
        maxReceiveCount: 3,
      },
    });

    // ECR Repository for RootStar physics engine
    const rootstarRepository = new ecr.Repository(this, 'RootstarRepository', {
      repositoryName: 'binelek/rootstar',
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      lifecycleRules: [
        {
          maxImageCount: 10,
          description: 'Keep only 10 images',
        },
      ],
    });

    // ECR Repository for OpenFOAM visualization
    const openfoamRepository = new ecr.Repository(this, 'OpenfoamRepository', {
      repositoryName: 'binelek/openfoam',
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      lifecycleRules: [
        {
          maxImageCount: 5,
          description: 'Keep only 5 images',
        },
      ],
    });

    // Log group for RootStar
    const rootstarLogGroup = new logs.LogGroup(this, 'RootstarLogGroup', {
      logGroupName: '/ecs/binelek-rootstar',
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Task execution role
    const executionRole = new iam.Role(this, 'SimulationExecutionRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          'service-role/AmazonECSTaskExecutionRolePolicy'
        ),
      ],
    });

    // Task role with S3 and SQS access
    const taskRole = new iam.Role(this, 'SimulationTaskRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
    });

    simulationBucket.grantReadWrite(taskRole);
    simulationQueue.grantConsumeMessages(taskRole);
    simulationQueue.grantSendMessages(taskRole);

    // RootStar Task Definition (Physics Engine - Casimir, FDTD, Vacuum)
    const rootstarTaskDef = new ecs.FargateTaskDefinition(this, 'RootstarTaskDef', {
      memoryLimitMiB: 2048,
      cpu: 1024,
      executionRole,
      taskRole,
    });

    const rootstarContainer = rootstarTaskDef.addContainer('rootstar', {
      image: ecs.ContainerImage.fromEcrRepository(rootstarRepository, 'latest'),
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'rootstar',
        logGroup: rootstarLogGroup,
      }),
      environment: {
        RUST_LOG: 'rootstar_api=info,tower_http=info',
        ROOTSTAR_API_PORT: '8080',
        S3_BUCKET: simulationBucket.bucketName,
        SQS_QUEUE_URL: simulationQueue.queueUrl,
        AWS_REGION: this.region,
      },
      healthCheck: {
        command: ['CMD-SHELL', 'wget -q --spider http://localhost:8080/health || exit 1'],
        interval: cdk.Duration.seconds(30),
        timeout: cdk.Duration.seconds(5),
        retries: 3,
        startPeriod: cdk.Duration.seconds(30),
      },
    });

    rootstarContainer.addPortMappings({
      containerPort: 8080,
      protocol: ecs.Protocol.TCP,
    });

    // RootStar Fargate Service
    this.rootstarService = new ecs.FargateService(this, 'RootstarService', {
      cluster: props.cluster,
      taskDefinition: rootstarTaskDef,
      desiredCount: 1,
      securityGroups: [props.ecsSecurityGroup],
      vpcSubnets: {
        subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
      },
      serviceName: 'binelek-rootstar',
      circuitBreaker: {
        rollback: true,
      },
      enableExecuteCommand: true,
    });

    // Service Discovery (Cloud Map) for inter-service communication
    const namespace = props.cluster.addDefaultCloudMapNamespace({
      name: 'binelek.local',
    });

    this.rootstarService.enableCloudMap({
      name: 'rootstar',
      cloudMapNamespace: namespace,
    });

    // Auto Scaling for RootStar (based on queue depth)
    const rootstarScaling = this.rootstarService.autoScaleTaskCount({
      minCapacity: 1,
      maxCapacity: 8,
    });

    rootstarScaling.scaleOnCpuUtilization('RootstarCpuScaling', {
      targetUtilizationPercent: 70,
      scaleInCooldown: cdk.Duration.seconds(300),
      scaleOutCooldown: cdk.Duration.seconds(60),
    });

    // OpenFOAM Visualization Task (runs on-demand)
    const openfoamTaskDef = new ecs.FargateTaskDefinition(this, 'OpenfoamTaskDef', {
      memoryLimitMiB: 4096,
      cpu: 2048,
      executionRole,
      taskRole,
    });

    openfoamTaskDef.addContainer('openfoam', {
      image: ecs.ContainerImage.fromEcrRepository(openfoamRepository, 'latest'),
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'openfoam',
        logGroup: new logs.LogGroup(this, 'OpenfoamLogGroup', {
          logGroupName: '/ecs/binelek-openfoam',
          retention: logs.RetentionDays.THREE_DAYS,
          removalPolicy: cdk.RemovalPolicy.DESTROY,
        }),
      }),
      environment: {
        S3_BUCKET: simulationBucket.bucketName,
        AWS_REGION: this.region,
      },
    });

    // Outputs
    new cdk.CfnOutput(this, 'SimulationBucketName', {
      value: simulationBucket.bucketName,
      description: 'S3 bucket for simulation data',
      exportName: 'BinelekSimulationBucket',
    });

    new cdk.CfnOutput(this, 'SimulationQueueUrl', {
      value: simulationQueue.queueUrl,
      description: 'SQS queue for simulation jobs',
      exportName: 'BinelekSimulationQueueUrl',
    });

    new cdk.CfnOutput(this, 'RootstarRepositoryUri', {
      value: rootstarRepository.repositoryUri,
      description: 'ECR Repository URI for RootStar',
      exportName: 'BinelekRootstarRepositoryUri',
    });

    new cdk.CfnOutput(this, 'OpenfoamRepositoryUri', {
      value: openfoamRepository.repositoryUri,
      description: 'ECR Repository URI for OpenFOAM',
      exportName: 'BinelekOpenfoamRepositoryUri',
    });
  }
}
