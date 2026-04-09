import axios, { AxiosInstance } from "axios";

interface JiraTicket {
  key: string;
  summary: string;
  description: string;
  status: string;
  assignee: string | null;
  priority: string;
  labels: string[];
  components: string[];
  acceptanceCriteria?: string;
  storyPoints?: number;
  linkedIssues: Array<{
    key: string;
    type: string;
    summary: string;
  }>;
}

interface JiraProject {
  key: string;
  name: string;
  projectType: string;
}

interface JiraBoard {
  id: number;
  name: string;
  type: string;
  projectKey: string;
}

export class JiraConnector {
  private client: AxiosInstance;
  private agileClient: AxiosInstance;
  private baseUrl: string;

  constructor() {
    this.baseUrl = (process.env.JIRA_BASE_URL || "").replace(/\/$/, "");
    const email = process.env.JIRA_EMAIL || "";
    const apiToken = process.env.JIRA_API_TOKEN || "";

    const authHeader = `Basic ${Buffer.from(`${email}:${apiToken}`).toString("base64")}`;

    this.client = axios.create({
      baseURL: `${this.baseUrl}/rest/api/2`,
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
    });

    this.agileClient = axios.create({
      baseURL: `${this.baseUrl}/rest/agile/1.0`,
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
    });
  }

  async getIssue(issueKey: string): Promise<JiraTicket | null> {
    try {
      const response = await this.client.get(`/issue/${issueKey}`, {
        params: {
          fields: "summary,description,status,assignee,priority,labels,components,customfield_10001,issuelinks",
        },
      });

      const issue = response.data;
      return {
        key: issue.key,
        summary: issue.fields.summary,
        description: this.extractDescription(issue.fields.description),
        status: issue.fields.status?.name || "Unknown",
        assignee: issue.fields.assignee?.displayName || null,
        priority: issue.fields.priority?.name || "None",
        labels: issue.fields.labels || [],
        components: issue.fields.components?.map((c: any) => c.name) || [],
        acceptanceCriteria: issue.fields.customfield_10001 || "",
        linkedIssues: issue.fields.issuelinks?.map((link: any) => ({
          key: link.outwardIssue?.key || link.inwardIssue?.key,
          type: link.type.name,
          summary: link.outwardIssue?.fields?.summary || link.inwardIssue?.fields?.summary,
        })) || [],
      };
    } catch (error) {
      console.error(`Error fetching issue ${issueKey}:`, error);
      return null;
    }
  }

  private extractDescription(description: any): string {
    if (!description) return "";
    if (typeof description === "string") return description;
    if (description.content) {
      return description.content
        .map((block: any) => {
          if (block.content) {
            return block.content.map((item: any) => item.text || "").join("");
          }
          return "";
        })
        .join("\n");
    }
    return "";
  }

  async searchTickets(jql: string, maxResults: number = 50): Promise<JiraTicket[]> {
    try {
      // First try the standard search endpoint
      const response = await this.client.get("/search", {
        params: {
          jql,
          maxResults,
          fields: "summary,description,status,assignee,priority,labels,components,customfield_10001,issuelinks",
        },
      });

      return response.data.issues.map((issue: any) => this.mapIssue(issue));
    } catch (error: any) {
      // If search endpoint is disabled (410), try alternative methods
      if (error.response?.status === 410) {
        console.log("Search endpoint disabled, using alternative method...");
        return this.searchViaBoard(jql, maxResults);
      }
      console.error("Jira search error:", error);
      throw error;
    }
  }

  private mapIssue(issue: any): JiraTicket {
    return {
      key: issue.key,
      summary: issue.fields.summary,
      description: this.extractDescription(issue.fields.description),
      status: issue.fields.status?.name || "Unknown",
      assignee: issue.fields.assignee?.displayName || null,
      priority: issue.fields.priority?.name || "None",
      labels: issue.fields.labels || [],
      components: issue.fields.components?.map((c: any) => c.name) || [],
      acceptanceCriteria: issue.fields.customfield_10001 || "",
      linkedIssues: issue.fields.issuelinks?.map((link: any) => ({
        key: link.outwardIssue?.key || link.inwardIssue?.key,
        type: link.type.name,
        summary: link.outwardIssue?.fields?.summary || link.inwardIssue?.fields?.summary,
      })) || [],
    };
  }

  async searchViaBoard(jql: string, maxResults: number = 50): Promise<JiraTicket[]> {
    // Extract project key from JQL if present
    const projectMatch = jql.match(/project\s*=\s*["']?(\w+)["']?/i);
    const projectKey = projectMatch ? projectMatch[1] : null;

    if (!projectKey) {
      // Can't search without a project in fallback mode
      return [];
    }

    try {
      // Find boards for the project
      const boardsResponse = await this.agileClient.get("/board", {
        params: { projectKeyOrId: projectKey, maxResults: 1 },
      });

      if (boardsResponse.data.values.length === 0) {
        return [];
      }

      const boardId = boardsResponse.data.values[0].id;

      // Get issues from the board's backlog
      const issuesResponse = await this.agileClient.get(`/board/${boardId}/issue`, {
        params: { maxResults },
      });

      return issuesResponse.data.issues.map((issue: any) => this.mapIssue(issue));
    } catch (error) {
      console.error("Error in searchViaBoard:", error);
      return [];
    }
  }

  async getBoards(projectKey?: string): Promise<JiraBoard[]> {
    try {
      const params: any = { maxResults: 50 };
      if (projectKey) {
        params.projectKeyOrId = projectKey;
      }

      const response = await this.agileClient.get("/board", { params });
      return response.data.values.map((board: any) => ({
        id: board.id,
        name: board.name,
        type: board.type,
        projectKey: board.location?.projectKey || "",
      }));
    } catch (error) {
      console.error("Error fetching boards:", error);
      return [];
    }
  }

  async getBoardIssues(boardId: number, maxResults: number = 50): Promise<JiraTicket[]> {
    try {
      const response = await this.agileClient.get(`/board/${boardId}/issue`, {
        params: { maxResults },
      });

      return response.data.issues.map((issue: any) => this.mapIssue(issue));
    } catch (error) {
      console.error(`Error fetching issues for board ${boardId}:`, error);
      return [];
    }
  }

  async getSprintIssues(boardId: number, sprintId: number): Promise<JiraTicket[]> {
    try {
      const response = await this.agileClient.get(`/board/${boardId}/sprint/${sprintId}/issue`);
      return response.data.issues.map((issue: any) => this.mapIssue(issue));
    } catch (error) {
      console.error(`Error fetching sprint issues:`, error);
      return [];
    }
  }

  async getSprints(boardId: number): Promise<Array<{ id: number; name: string; state: string }>> {
    try {
      const response = await this.agileClient.get(`/board/${boardId}/sprint`);
      return response.data.values.map((sprint: any) => ({
        id: sprint.id,
        name: sprint.name,
        state: sprint.state,
      }));
    } catch (error) {
      console.error(`Error fetching sprints for board ${boardId}:`, error);
      return [];
    }
  }

  async getProjects(): Promise<JiraProject[]> {
    try {
      const response = await this.client.get("/project");
      return response.data.map((project: any) => ({
        key: project.key,
        name: project.name,
        projectType: project.projectTypeKey,
      }));
    } catch (error) {
      console.error("Error fetching Jira projects:", error);
      return [];
    }
  }

  async getBacklogItems(projectKey: string, sprintName?: string): Promise<JiraTicket[]> {
    // Use the Agile API to get backlog items
    try {
      const boards = await this.getBoards(projectKey);
      if (boards.length === 0) {
        return [];
      }

      const boardId = boards[0].id;

      if (sprintName) {
        const sprints = await this.getSprints(boardId);
        const sprint = sprints.find(s => s.name.toLowerCase().includes(sprintName.toLowerCase()));
        if (sprint) {
          return this.getSprintIssues(boardId, sprint.id);
        }
      }

      // Get backlog issues
      const response = await this.agileClient.get(`/board/${boardId}/backlog`, {
        params: { maxResults: 100 },
      });

      return response.data.issues.map((issue: any) => this.mapIssue(issue));
    } catch (error) {
      console.error("Error fetching backlog items:", error);
      return [];
    }
  }

  async getRelatedTickets(serviceOrComponent: string): Promise<JiraTicket[]> {
    // In fallback mode, we can't do text search, so return empty
    // The user can use getIssue() with specific issue keys
    try {
      return await this.searchTickets(
        `(labels = "${serviceOrComponent}" OR component = "${serviceOrComponent}") ORDER BY updated DESC`,
        50
      );
    } catch {
      return [];
    }
  }

  async getTicketsByEpic(epicKey: string): Promise<JiraTicket[]> {
    try {
      return await this.searchTickets(`"Epic Link" = ${epicKey} ORDER BY rank`, 100);
    } catch {
      return [];
    }
  }
}
