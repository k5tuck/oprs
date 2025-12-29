/**
 * Migration script to add existing papers to Neo4j knowledge graph.
 * Run with: npx tsx scripts/migrate-papers-to-neo4j.ts
 */

import { db, schema, createKnowledgeGraphService } from '@oprs/database';

async function migratePapersToNeo4j() {
  console.log('Starting paper migration to Neo4j...\n');

  // Get all papers from PostgreSQL
  const papers = await db.select().from(schema.papers);

  console.log(`Found ${papers.length} papers to migrate\n`);

  if (papers.length === 0) {
    console.log('No papers to migrate.');
    return;
  }

  const kgService = createKnowledgeGraphService();
  let successCount = 0;
  let errorCount = 0;

  for (const paper of papers) {
    try {
      console.log(`Processing: ${paper.title}`);

      await kgService.ingestPaper({
        id: paper.id,
        title: paper.title,
        authors: (paper.authors ?? []) as string[],
        abstract: paper.abstract ?? '',
        source: paper.source,
        url: paper.url ?? undefined,
        arxivId: paper.arxivId ?? undefined,
        doi: paper.doi ?? undefined,
        projectId: paper.projectId,
      });

      successCount++;
      console.log(`  ✓ Added to knowledge graph`);
    } catch (error) {
      errorCount++;
      console.error(`  ✗ Failed:`, error instanceof Error ? error.message : error);
    }
  }

  await kgService.close();

  console.log(`\n=== Migration Complete ===`);
  console.log(`Successful: ${successCount}`);
  console.log(`Failed: ${errorCount}`);
  console.log(`Total: ${papers.length}`);

  process.exit(0);
}

migratePapersToNeo4j().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
