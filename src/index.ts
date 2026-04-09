#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import dotenv from "dotenv";

import { JiraConnector } from "./connectors/jira.js";
import { ConfluenceConnector } from "./connectors/confluence.js";
import { GitConnector } from "./connectors/git.js";
import { ApiSchemaConnector } from "./connectors/api-schema.js";

import { generateSystemInteractionDoc } from "./tools/system-interaction-doc.js";
import { analyzeImpact } from "./tools/impact-analysis.js";
import { prepareGrooming } from "./tools/grooming-prep.js";

dotenv.config();

const server = new Server(
  {
    name: "ba-workflow-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  }
);

// Initialize connectors
const jiraConnector = new JiraConnector();
const confluenceConnector = new ConfluenceConnector();
const gitConnector = new GitConnector();
const apiSchemaConnector = new ApiSchemaConnector();

// ============================================
// TOOLS DEFINITION
// ============================================
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      // 1. System Interaction Document Generator
      {
        name: "generate_system_interaction_doc",
        description: `Generates a System Interaction Document by analyzing:
          - Architecture diagrams from Confluence
          - API schemas from OpenAPI/Swagger specs
          - Service catalogs
          - Git repository structure
          Returns a comprehensive document showing how systems interact.`,
        inputSchema: {
          type: "object" as const,
          properties: {
            project_key: {
              type: "string",
              description: "Jira project key (e.g., 'PROJ')",
            },
            services: {
              type: "array",
              items: { type: "string" },
              description: "List of service names to analyze",
            },
            include_api_details: {
              type: "boolean",
              description: "Include detailed API endpoint information",
              default: true,
            },
          },
          required: ["project_key", "services"],
        },
      },

      // 2. Impact Analysis Tool
      {
        name: "analyze_impact",
        description: `Performs comprehensive impact analysis for a proposed change:
          - Identifies affected APIs
          - Lists impacted services
          - Finds related Jira tickets
          - Maps downstream systems
          - Identifies affected test cases
          Returns a detailed Impact Analysis Report.`,
        inputSchema: {
          type: "object" as const,
          properties: {
            change_description: {
              type: "string",
              description: "Description of the proposed change",
            },
            affected_service: {
              type: "string",
              description: "Primary service being changed",
            },
            change_type: {
              type: "string",
              enum: ["api_change", "database_change", "config_change", "feature_addition", "bug_fix"],
              description: "Type of change being made",
            },
          },
          required: ["change_description", "affected_service"],
        },
      },

      // 3. Grooming Preparation Tool
      {
        name: "prepare_grooming",
        description: `Analyzes backlog items before grooming session to detect:
          - Duplicate stories
          - Missing acceptance criteria
          - Unclear scope
          - Conflicting tickets
          - Technical dependencies
          Returns a Grooming Preparation Report.`,
        inputSchema: {
          type: "object" as const,
          properties: {
            project_key: {
              type: "string",
              description: "Jira project key",
            },
            sprint_name: {
              type: "string",
              description: "Sprint name to analyze (optional - analyzes backlog if not provided)",
            },
            include_tech_debt: {
              type: "boolean",
              description: "Include technical debt items in analysis",
              default: true,
            },
          },
          required: ["project_key"],
        },
      },

      // 4. Jira Query Tool
      {
        name: "search_jira",
        description: "Search Jira tickets using JQL query",
        inputSchema: {
          type: "object" as const,
          properties: {
            jql: {
              type: "string",
              description: "JQL query string",
            },
            max_results: {
              type: "number",
              description: "Maximum number of results",
              default: 50,
            },
          },
          required: ["jql"],
        },
      },

      // 5. Get API Schema Tool
      {
        name: "get_api_schema",
        description: "Retrieve OpenAPI/Swagger schema for a service",
        inputSchema: {
          type: "object" as const,
          properties: {
            service_name: {
              type: "string",
              description: "Name of the service",
            },
          },
          required: ["service_name"],
        },
      },

      // 6. Analyze Dependencies Tool
      {
        name: "analyze_dependencies",
        description: "Analyze service dependencies from git repos and API schemas",
        inputSchema: {
          type: "object" as const,
          properties: {
            service_name: {
              type: "string",
              description: "Service to analyze",
            },
            depth: {
              type: "number",
              description: "Depth of dependency analysis (1-3)",
              default: 2,
            },
          },
          required: ["service_name"],
        },
      },

      // 7. Get Single Jira Issue
      {
        name: "get_jira_issue",
        description: "Get details of a specific Jira issue by its key (e.g., BEDROCK-4142)",
        inputSchema: {
          type: "object" as const,
          properties: {
            issue_key: {
              type: "string",
              description: "The Jira issue key (e.g., BEDROCK-4142)",
            },
          },
          required: ["issue_key"],
        },
      },

      // 8. List Jira Projects
      {
        name: "list_jira_projects",
        description: "List all Jira projects you have access to",
        inputSchema: {
          type: "object" as const,
          properties: {},
        },
      },

      // 9. Get Project Boards
      {
        name: "get_project_boards",
        description: "Get all boards for a Jira project",
        inputSchema: {
          type: "object" as const,
          properties: {
            project_key: {
              type: "string",
              description: "The Jira project key (e.g., BEDROCK)",
            },
          },
          required: ["project_key"],
        },
      },

      // 10. Get Board Issues
      {
        name: "get_board_issues",
        description: "Get issues from a specific Jira board",
        inputSchema: {
          type: "object" as const,
          properties: {
            board_id: {
              type: "number",
              description: "The board ID (get from get_project_boards)",
            },
            max_results: {
              type: "number",
              description: "Maximum number of issues to return",
              default: 50,
            },
          },
          required: ["board_id"],
        },
      },

      // 11. Get Sprints
      {
        name: "get_sprints",
        description: "Get all sprints for a board",
        inputSchema: {
          type: "object" as const,
          properties: {
            board_id: {
              type: "number",
              description: "The board ID",
            },
          },
          required: ["board_id"],
        },
      },
    ],
  };
});

// ============================================
// TOOL EXECUTION HANDLER
// ============================================
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "generate_system_interaction_doc": {
        const result = await generateSystemInteractionDoc(
          args as { project_key: string; services: string[]; include_api_details?: boolean },
          { jira: jiraConnector, confluence: confluenceConnector, git: gitConnector, apiSchema: apiSchemaConnector }
        );
        return { content: [{ type: "text", text: result }] };
      }

      case "analyze_impact": {
        const result = await analyzeImpact(
          args as { change_description: string; affected_service: string; change_type?: string },
          { jira: jiraConnector, confluence: confluenceConnector, git: gitConnector, apiSchema: apiSchemaConnector }
        );
        return { content: [{ type: "text", text: result }] };
      }

      case "prepare_grooming": {
        const result = await prepareGrooming(
          args as { project_key: string; sprint_name?: string; include_tech_debt?: boolean },
          { jira: jiraConnector }
        );
        return { content: [{ type: "text", text: result }] };
      }

      case "search_jira": {
        const tickets = await jiraConnector.searchTickets(
          (args as { jql: string; max_results?: number }).jql,
          (args as { max_results?: number }).max_results || 50
        );
        return { content: [{ type: "text", text: JSON.stringify(tickets, null, 2) }] };
      }

      case "get_api_schema": {
        const schema = await apiSchemaConnector.getSchema(
          (args as { service_name: string }).service_name
        );
        return { content: [{ type: "text", text: JSON.stringify(schema, null, 2) }] };
      }

      case "analyze_dependencies": {
        const deps = await gitConnector.analyzeDependencies(
          (args as { service_name: string }).service_name,
          (args as { depth?: number }).depth || 2
        );
        return { content: [{ type: "text", text: JSON.stringify(deps, null, 2) }] };
      }

      case "get_jira_issue": {
        const issue = await jiraConnector.getIssue(
          (args as { issue_key: string }).issue_key
        );
        if (issue) {
          return { content: [{ type: "text", text: JSON.stringify(issue, null, 2) }] };
        }
        return { content: [{ type: "text", text: "Issue not found" }] };
      }

      case "list_jira_projects": {
        const projects = await jiraConnector.getProjects();
        const formatted = projects.map(p => `${p.key}: ${p.name}`).join("\n");
        return { content: [{ type: "text", text: `Found ${projects.length} projects:\n\n${formatted}` }] };
      }

      case "get_project_boards": {
        const boards = await jiraConnector.getBoards(
          (args as { project_key: string }).project_key
        );
        return { content: [{ type: "text", text: JSON.stringify(boards, null, 2) }] };
      }

      case "get_board_issues": {
        const issues = await jiraConnector.getBoardIssues(
          (args as { board_id: number }).board_id,
          (args as { max_results?: number }).max_results || 50
        );
        return { content: [{ type: "text", text: JSON.stringify(issues, null, 2) }] };
      }

      case "get_sprints": {
        const sprints = await jiraConnector.getSprints(
          (args as { board_id: number }).board_id
        );
        return { content: [{ type: "text", text: JSON.stringify(sprints, null, 2) }] };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: `Error: ${errorMessage}` }] };
  }
});

// ============================================
// RESOURCES DEFINITION
// ============================================
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: "jira://projects",
        name: "Jira Projects",
        description: "List of all Jira projects",
        mimeType: "application/json",
      },
      {
        uri: "confluence://spaces",
        name: "Confluence Spaces",
        description: "List of Confluence spaces with documentation",
        mimeType: "application/json",
      },
      {
        uri: "api://catalog",
        name: "API Catalog",
        description: "Catalog of all available APIs and their schemas",
        mimeType: "application/json",
      },
      {
        uri: "git://repositories",
        name: "Git Repositories",
        description: "List of relevant Git repositories",
        mimeType: "application/json",
      },
    ],
  };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const { uri } = request.params;

  switch (uri) {
    case "jira://projects":
      const projects = await jiraConnector.getProjects();
      return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(projects) }] };

    case "confluence://spaces":
      const spaces = await confluenceConnector.getSpaces();
      return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(spaces) }] };

    case "api://catalog":
      const catalog = await apiSchemaConnector.getCatalog();
      return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(catalog) }] };

    case "git://repositories":
      const repos = await gitConnector.getRepositories();
      return { contents: [{ uri, mimeType: "application/json", text: JSON.stringify(repos) }] };

    default:
      throw new Error(`Unknown resource: ${uri}`);
  }
});

// ============================================
// START SERVER
// ============================================
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("BA Workflow MCP Server running on stdio");
}

main().catch(console.error);
