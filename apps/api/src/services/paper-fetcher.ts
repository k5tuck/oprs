/**
 * Paper Fetcher Service
 * Integrates with arXiv, PubMed, and CrossRef/DOI APIs to fetch research papers
 */

import { db, schema } from '@oprs/database';
import { eq } from 'drizzle-orm';

// Types
export interface FetchedPaper {
  title: string;
  authors: string[];
  abstract: string;
  source: 'arxiv' | 'pubmed' | 'doi' | 'crossref';
  url: string;
  pdfUrl?: string;
  arxivId?: string;
  doi?: string;
  pubmedId?: string;
  publishedDate?: string;
  journal?: string;
  categories?: string[];
  citations?: number;
}

export interface SearchOptions {
  maxResults?: number;
  startIndex?: number;
  sortBy?: 'relevance' | 'date';
  dateFrom?: string;
  dateTo?: string;
}

// arXiv API
export async function searchArxiv(query: string, options: SearchOptions = {}): Promise<FetchedPaper[]> {
  const { maxResults = 20, startIndex = 0, sortBy = 'relevance' } = options;

  // arXiv API uses Atom feed
  const sortOrder = sortBy === 'date' ? 'submittedDate' : 'relevance';
  const url = `http://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=${startIndex}&max_results=${maxResults}&sortBy=${sortOrder}&sortOrder=descending`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xml = await response.text();
    return parseArxivResponse(xml);
  } catch (error) {
    console.error('arXiv search error:', error);
    return [];
  }
}

function parseArxivResponse(xml: string): FetchedPaper[] {
  const papers: FetchedPaper[] = [];

  // Parse XML entries
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;

  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];

    // Extract fields
    const title = extractXmlField(entry, 'title')?.replace(/\s+/g, ' ').trim();
    const abstract = extractXmlField(entry, 'summary')?.replace(/\s+/g, ' ').trim();
    const published = extractXmlField(entry, 'published');
    const arxivId = extractXmlField(entry, 'id')?.replace('http://arxiv.org/abs/', '');

    // Extract authors
    const authors: string[] = [];
    const authorRegex = /<author>\s*<name>([^<]+)<\/name>/g;
    let authorMatch;
    while ((authorMatch = authorRegex.exec(entry)) !== null) {
      authors.push(authorMatch[1].trim());
    }

    // Extract categories
    const categories: string[] = [];
    const categoryRegex = /<category[^>]*term="([^"]+)"/g;
    let catMatch;
    while ((catMatch = categoryRegex.exec(entry)) !== null) {
      categories.push(catMatch[1]);
    }

    // Extract DOI if present
    const doiMatch = entry.match(/<arxiv:doi[^>]*>([^<]+)<\/arxiv:doi>/);
    const doi = doiMatch ? doiMatch[1] : undefined;

    // Extract PDF link
    const pdfMatch = entry.match(/<link[^>]*title="pdf"[^>]*href="([^"]+)"/);
    const pdfUrl = pdfMatch ? pdfMatch[1] : arxivId ? `https://arxiv.org/pdf/${arxivId}.pdf` : undefined;

    if (title && abstract && arxivId) {
      papers.push({
        title,
        authors,
        abstract,
        source: 'arxiv',
        url: `https://arxiv.org/abs/${arxivId}`,
        pdfUrl,
        arxivId,
        doi,
        publishedDate: published,
        categories,
      });
    }
  }

  return papers;
}

// PubMed API (using E-utilities)
export async function searchPubmed(query: string, options: SearchOptions = {}): Promise<FetchedPaper[]> {
  const { maxResults = 20, startIndex = 0 } = options;

  try {
    // First, search for IDs
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retstart=${startIndex}&retmax=${maxResults}&retmode=json&sort=relevance`;

    const searchResponse = await fetch(searchUrl);
    if (!searchResponse.ok) {
      throw new Error(`PubMed search error: ${searchResponse.status}`);
    }

    const searchData = await searchResponse.json() as { esearchresult?: { idlist?: string[] } };
    const ids = searchData.esearchresult?.idlist || [];

    if (ids.length === 0) {
      return [];
    }

    // Fetch details for each ID
    const fetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${ids.join(',')}&retmode=xml`;

    const fetchResponse = await fetch(fetchUrl);
    if (!fetchResponse.ok) {
      throw new Error(`PubMed fetch error: ${fetchResponse.status}`);
    }

    const xml = await fetchResponse.text();
    return parsePubmedResponse(xml);
  } catch (error) {
    console.error('PubMed search error:', error);
    return [];
  }
}

function parsePubmedResponse(xml: string): FetchedPaper[] {
  const papers: FetchedPaper[] = [];

  const articleRegex = /<PubmedArticle>([\s\S]*?)<\/PubmedArticle>/g;
  let match;

  while ((match = articleRegex.exec(xml)) !== null) {
    const article = match[1];

    // Extract PMID
    const pmidMatch = article.match(/<PMID[^>]*>(\d+)<\/PMID>/);
    const pubmedId = pmidMatch ? pmidMatch[1] : undefined;

    // Extract title
    const titleMatch = article.match(/<ArticleTitle>([^<]+)<\/ArticleTitle>/);
    const title = titleMatch ? titleMatch[1].trim() : undefined;

    // Extract abstract
    const abstractMatch = article.match(/<AbstractText[^>]*>([^<]+)<\/AbstractText>/);
    const abstract = abstractMatch ? abstractMatch[1].trim() : 'Abstract not available';

    // Extract authors
    const authors: string[] = [];
    const authorRegex = /<Author[^>]*>[\s\S]*?<LastName>([^<]+)<\/LastName>[\s\S]*?<ForeName>([^<]+)<\/ForeName>[\s\S]*?<\/Author>/g;
    let authorMatch;
    while ((authorMatch = authorRegex.exec(article)) !== null) {
      authors.push(`${authorMatch[2]} ${authorMatch[1]}`);
    }

    // Extract DOI
    const doiMatch = article.match(/<ArticleId IdType="doi">([^<]+)<\/ArticleId>/);
    const doi = doiMatch ? doiMatch[1] : undefined;

    // Extract journal
    const journalMatch = article.match(/<Title>([^<]+)<\/Title>/);
    const journal = journalMatch ? journalMatch[1] : undefined;

    // Extract publication date
    const yearMatch = article.match(/<PubDate>[\s\S]*?<Year>(\d+)<\/Year>/);
    const monthMatch = article.match(/<PubDate>[\s\S]*?<Month>([^<]+)<\/Month>/);
    const publishedDate = yearMatch ? `${yearMatch[1]}${monthMatch ? `-${monthMatch[1]}` : ''}` : undefined;

    if (title && pubmedId) {
      papers.push({
        title,
        authors,
        abstract,
        source: 'pubmed',
        url: `https://pubmed.ncbi.nlm.nih.gov/${pubmedId}/`,
        pubmedId,
        doi,
        journal,
        publishedDate,
      });
    }
  }

  return papers;
}

// CrossRef API (for DOI lookup and search)
export async function searchCrossref(query: string, options: SearchOptions = {}): Promise<FetchedPaper[]> {
  const { maxResults = 20, startIndex = 0 } = options;

  try {
    const url = `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${maxResults}&offset=${startIndex}&sort=relevance&order=desc`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'OPRS-Research-Platform/1.0 (mailto:research@oprs.io)',
      },
    });

    if (!response.ok) {
      throw new Error(`CrossRef API error: ${response.status}`);
    }

    const data = await response.json();
    return parseCrossrefResponse(data);
  } catch (error) {
    console.error('CrossRef search error:', error);
    return [];
  }
}

function parseCrossrefResponse(data: any): FetchedPaper[] {
  const items = data.message?.items || [];

  return items.map((item: any) => {
    const title = Array.isArray(item.title) ? item.title[0] : item.title;
    const authors = (item.author || []).map((a: any) =>
      `${a.given || ''} ${a.family || ''}`.trim()
    );
    const abstract = item.abstract?.replace(/<[^>]*>/g, '') || 'Abstract not available';

    // Get publication date
    const dateParts = item.published?.['date-parts']?.[0] || item.created?.['date-parts']?.[0];
    const publishedDate = dateParts ? dateParts.join('-') : undefined;

    // Get PDF link if available
    const pdfLink = item.link?.find((l: any) => l['content-type'] === 'application/pdf');

    return {
      title: title || 'Untitled',
      authors,
      abstract,
      source: 'crossref' as const,
      url: item.URL || `https://doi.org/${item.DOI}`,
      pdfUrl: pdfLink?.URL,
      doi: item.DOI,
      journal: item['container-title']?.[0],
      publishedDate,
      citations: item['is-referenced-by-count'],
    };
  }).filter((p: FetchedPaper) => p.title !== 'Untitled');
}

// Lookup paper by DOI
export async function fetchByDoi(doi: string): Promise<FetchedPaper | null> {
  try {
    const url = `https://api.crossref.org/works/${encodeURIComponent(doi)}`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'OPRS-Research-Platform/1.0 (mailto:research@oprs.io)',
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`CrossRef API error: ${response.status}`);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = await response.json() as { message: any };
    const papers = parseCrossrefResponse({ message: { items: [data.message] } });
    return papers[0] || null;
  } catch (error) {
    console.error('DOI lookup error:', error);
    return null;
  }
}

// Lookup paper by arXiv ID
export async function fetchByArxivId(arxivId: string): Promise<FetchedPaper | null> {
  try {
    // Clean the ID
    const cleanId = arxivId.replace('arXiv:', '').replace('arxiv:', '');
    const url = `http://export.arxiv.org/api/query?id_list=${cleanId}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xml = await response.text();
    const papers = parseArxivResponse(xml);
    return papers[0] || null;
  } catch (error) {
    console.error('arXiv lookup error:', error);
    return null;
  }
}

// Unified search across all sources
export async function searchAllSources(
  query: string,
  options: SearchOptions = {}
): Promise<{ arxiv: FetchedPaper[]; pubmed: FetchedPaper[]; crossref: FetchedPaper[] }> {
  const perSource = Math.ceil((options.maxResults || 20) / 3);

  const [arxiv, pubmed, crossref] = await Promise.all([
    searchArxiv(query, { ...options, maxResults: perSource }),
    searchPubmed(query, { ...options, maxResults: perSource }),
    searchCrossref(query, { ...options, maxResults: perSource }),
  ]);

  return { arxiv, pubmed, crossref };
}

// Helper to extract XML field
function extractXmlField(xml: string, field: string): string | undefined {
  const regex = new RegExp(`<${field}[^>]*>([\\s\\S]*?)<\\/${field}>`);
  const match = xml.match(regex);
  return match ? match[1] : undefined;
}

// Save fetched paper to database
export async function saveFetchedPaper(
  paper: FetchedPaper,
  projectId: string
): Promise<{ id: string; alreadyExists: boolean }> {
  // Check if paper already exists (by DOI or arXiv ID)
  if (paper.doi) {
    const existing = await db
      .select()
      .from(schema.papers)
      .where(eq(schema.papers.doi, paper.doi))
      .limit(1);

    if (existing.length > 0) {
      return { id: existing[0].id, alreadyExists: true };
    }
  }

  if (paper.arxivId) {
    const existing = await db
      .select()
      .from(schema.papers)
      .where(eq(schema.papers.arxivId, paper.arxivId))
      .limit(1);

    if (existing.length > 0) {
      return { id: existing[0].id, alreadyExists: true };
    }
  }

  // Insert new paper
  const newPaper = await db
    .insert(schema.papers)
    .values({
      projectId,
      title: paper.title,
      authors: paper.authors,
      abstract: paper.abstract,
      source: paper.source,
      url: paper.url,
      arxivId: paper.arxivId,
      doi: paper.doi,
      tags: paper.categories || [],
    })
    .returning();

  return { id: newPaper[0].id, alreadyExists: false };
}

export default {
  searchArxiv,
  searchPubmed,
  searchCrossref,
  searchAllSources,
  fetchByDoi,
  fetchByArxivId,
  saveFetchedPaper,
};
