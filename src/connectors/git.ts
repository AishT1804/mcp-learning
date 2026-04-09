import axios, { AxiosInstance } from "axios";

interface Repository {
  name: string;
  description: string;
  url: string;
  defaultBranch: string;
  language: string;
  lastUpdated: string;
}

interface Dependency {
  name: string;
  version: string;
  type: "runtime" | "dev";
}

interface ServiceDependency {
  service: string;
  dependencies: string[];
  dependents: string[];
  apiCalls: Array<{
    target: string;
    endpoints: string[];
  }>;
}

export class GitConnector {
  private githubClient: AxiosInstance;
  private gitlabClient: AxiosInstance;
  private useGitLab: boolean;

  constructor() {
    const githubToken = process.env.GITHUB_TOKEN || "";
    const gitlabToken = process.env.GITLAB_TOKEN || "";
    const gitlabUrl = process.env.GITLAB_URL || "https://gitlab.com";

    this.useGitLab = !!gitlabToken && !githubToken;

    this.githubClient = axios.create({
      baseURL: "https://api.github.com",
      headers: {
        Authorization: `Bearer ${githubToken}`,
        Accept: "application/vnd.github.v3+json",
      },
    });

    this.gitlabClient = axios.create({
      baseURL: `${gitlabUrl}/api/v4`,
      headers: {
        "PRIVATE-TOKEN": gitlabToken,
      },
    });
  }

  private get client(): AxiosInstance {
    return this.useGitLab ? this.gitlabClient : this.githubClient;
  }

  async getRepositories(): Promise<Repository[]> {
    try {
      if (this.useGitLab) {
        const response = await this.gitlabClient.get("/projects", {
          params: { membership: true, per_page: 100 },
        });
        return response.data.map((repo: any) => ({
          name: repo.name,
          description: repo.description || "",
          url: repo.web_url,
          defaultBranch: repo.default_branch,
          language: repo.language || "Unknown",
          lastUpdated: repo.last_activity_at,
        }));
      } else {
        const org = process.env.GITHUB_ORG || "";
        const response = await this.githubClient.get(`/orgs/${org}/repos`, {
          params: { per_page: 100 },
        });
        return response.data.map((repo: any) => ({
          name: repo.name,
          description: repo.description || "",
          url: repo.html_url,
          defaultBranch: repo.default_branch,
          language: repo.language || "Unknown",
          lastUpdated: repo.updated_at,
        }));
      }
    } catch (error) {
      console.error("Error fetching repositories:", error);
      return [];
    }
  }

  async getServiceCode(serviceName: string): Promise<{ files: string[]; content: Map<string, string> }> {
    try {
      const repos = await this.getRepositories();
      const serviceRepo = repos.find(
        (r) => r.name.toLowerCase().includes(serviceName.toLowerCase())
      );

      if (!serviceRepo) {
        return { files: [], content: new Map() };
      }

      // Get repository tree
      const org = process.env.GITHUB_ORG || "";
      const response = await this.githubClient.get(
        `/repos/${org}/${serviceRepo.name}/git/trees/${serviceRepo.defaultBranch}`,
        { params: { recursive: true } }
      );

      const files = response.data.tree
        .filter((item: any) => item.type === "blob")
        .map((item: any) => item.path);

      return { files, content: new Map() };
    } catch (error) {
      console.error("Error fetching service code:", error);
      return { files: [], content: new Map() };
    }
  }

  async analyzeDependencies(serviceName: string, depth: number = 2): Promise<ServiceDependency> {
    const result: ServiceDependency = {
      service: serviceName,
      dependencies: [],
      dependents: [],
      apiCalls: [],
    };

    try {
      const repos = await this.getRepositories();
      const serviceRepo = repos.find(
        (r) => r.name.toLowerCase().includes(serviceName.toLowerCase())
      );

      if (!serviceRepo) {
        return result;
      }

      // Analyze package.json or requirements.txt for dependencies
      const packageDeps = await this.getPackageDependencies(serviceName);
      result.dependencies = packageDeps.map((d) => d.name);

      // Search for API calls to other services
      const apiCalls = await this.findApiCalls(serviceName);
      result.apiCalls = apiCalls;

      // Find services that depend on this service
      if (depth > 1) {
        for (const repo of repos) {
          if (repo.name === serviceRepo.name) continue;
          const deps = await this.getPackageDependencies(repo.name);
          if (deps.some((d) => d.name.includes(serviceName))) {
            result.dependents.push(repo.name);
          }
        }
      }

      return result;
    } catch (error) {
      console.error("Error analyzing dependencies:", error);
      return result;
    }
  }

  async getPackageDependencies(serviceName: string): Promise<Dependency[]> {
    try {
      const org = process.env.GITHUB_ORG || "";
      
      // Try to get package.json
      const response = await this.githubClient.get(
        `/repos/${org}/${serviceName}/contents/package.json`
      );

      const content = Buffer.from(response.data.content, "base64").toString();
      const packageJson = JSON.parse(content);

      const deps: Dependency[] = [];

      if (packageJson.dependencies) {
        for (const [name, version] of Object.entries(packageJson.dependencies)) {
          deps.push({ name, version: version as string, type: "runtime" });
        }
      }

      if (packageJson.devDependencies) {
        for (const [name, version] of Object.entries(packageJson.devDependencies)) {
          deps.push({ name, version: version as string, type: "dev" });
        }
      }

      return deps;
    } catch {
      return [];
    }
  }

  async findApiCalls(serviceName: string): Promise<Array<{ target: string; endpoints: string[] }>> {
    // This would analyze code for HTTP calls to other services
    // Simplified implementation - in production would use AST parsing
    return [];
  }

  async getRecentChanges(serviceName: string, days: number = 30): Promise<Array<{
    sha: string;
    message: string;
    author: string;
    date: string;
    files: string[];
  }>> {
    try {
      const org = process.env.GITHUB_ORG || "";
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

      const response = await this.githubClient.get(`/repos/${org}/${serviceName}/commits`, {
        params: { since, per_page: 50 },
      });

      return response.data.map((commit: any) => ({
        sha: commit.sha.substring(0, 7),
        message: commit.commit.message,
        author: commit.commit.author.name,
        date: commit.commit.author.date,
        files: [],
      }));
    } catch {
      return [];
    }
  }
}
