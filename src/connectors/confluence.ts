import axios, { AxiosInstance } from "axios";

interface ConfluencePage {
  id: string;
  title: string;
  spaceKey: string;
  content: string;
  url: string;
  lastModified: string;
}

interface ConfluenceSpace {
  key: string;
  name: string;
  type: string;
}

export class ConfluenceConnector {
  private client: AxiosInstance;
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.CONFLUENCE_BASE_URL || "";
    const email = process.env.CONFLUENCE_EMAIL || "";
    const apiToken = process.env.CONFLUENCE_API_TOKEN || "";

    this.client = axios.create({
      baseURL: `${this.baseUrl}/rest/api`,
      headers: {
        Authorization: `Basic ${Buffer.from(`${email}:${apiToken}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
    });
  }

  async getSpaces(): Promise<ConfluenceSpace[]> {
    try {
      const response = await this.client.get("/space");
      return response.data.results.map((space: any) => ({
        key: space.key,
        name: space.name,
        type: space.type,
      }));
    } catch (error) {
      console.error("Error fetching Confluence spaces:", error);
      return [];
    }
  }

  async searchPages(query: string, spaceKey?: string): Promise<ConfluencePage[]> {
    try {
      let cql = `text ~ "${query}"`;
      if (spaceKey) {
        cql += ` AND space = "${spaceKey}"`;
      }

      const response = await this.client.get("/content/search", {
        params: {
          cql,
          limit: 25,
          expand: "body.storage,version",
        },
      });

      return response.data.results.map((page: any) => ({
        id: page.id,
        title: page.title,
        spaceKey: page.space?.key || "",
        content: this.stripHtml(page.body?.storage?.value || ""),
        url: `${this.baseUrl}${page._links.webui}`,
        lastModified: page.version?.when || "",
      }));
    } catch (error) {
      console.error("Confluence search error:", error);
      return [];
    }
  }

  async getArchitectureDiagrams(serviceName: string): Promise<ConfluencePage[]> {
    const queries = [
      `"architecture diagram" AND "${serviceName}"`,
      `"system diagram" AND "${serviceName}"`,
      `"service architecture" AND "${serviceName}"`,
    ];

    const results: ConfluencePage[] = [];
    for (const query of queries) {
      const pages = await this.searchPages(query);
      results.push(...pages);
    }

    // Remove duplicates
    const seen = new Set<string>();
    return results.filter((page) => {
      if (seen.has(page.id)) return false;
      seen.add(page.id);
      return true;
    });
  }

  async getServiceDocumentation(serviceName: string): Promise<ConfluencePage[]> {
    return this.searchPages(`"${serviceName}" AND (documentation OR runbook OR design)`);
  }

  async getPageContent(pageId: string): Promise<ConfluencePage | null> {
    try {
      const response = await this.client.get(`/content/${pageId}`, {
        params: {
          expand: "body.storage,space,version",
        },
      });

      return {
        id: response.data.id,
        title: response.data.title,
        spaceKey: response.data.space.key,
        content: this.stripHtml(response.data.body.storage.value),
        url: `${this.baseUrl}${response.data._links.webui}`,
        lastModified: response.data.version.when,
      };
    } catch (error) {
      console.error("Error fetching page content:", error);
      return null;
    }
  }

  private stripHtml(html: string): string {
    return html
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
}
