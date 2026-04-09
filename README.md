# BA Workflow MCP Server

An MCP (Model Context Protocol) server designed for Business Analysts to automate documentation, impact analysis, and grooming preparation workflows.

## Features

### 1. System Interaction Document Generator
Connects to multiple sources to automatically generate comprehensive system interaction documents:
- **Architecture Diagrams** from Confluence
- **API Schemas** from OpenAPI/Swagger specs
- **Service Catalogs** from internal registries
- **Git Repositories** for code dependencies

### 2. Impact Analysis Reports
Automatically analyzes proposed changes and identifies:
- Affected APIs
- Impacted services
- Related Jira tickets
- Downstream systems
- Test case recommendations

### 3. Grooming Preparation
Analyzes your backlog before grooming sessions to detect:
- Duplicate stories
- Missing acceptance criteria
- Unclear scope
- Conflicting tickets
- Technical dependencies

## Installation

### Prerequisites
- Node.js 18 or higher
- npm or yarn
- Access to Jira, Confluence, GitHub/GitLab (with API tokens)

### Setup

1. **Clone and install dependencies:**
```bash
npm install
```

2. **Configure environment variables:**
```bash
cp .env.example .env
```

Edit `.env` with your credentials:
```env
# Jira Configuration
JIRA_BASE_URL=https://your-company.atlassian.net
JIRA_EMAIL=your-email@company.com
JIRA_API_TOKEN=your-jira-api-token

# Confluence Configuration
CONFLUENCE_BASE_URL=https://your-company.atlassian.net/wiki
CONFLUENCE_EMAIL=your-email@company.com
CONFLUENCE_API_TOKEN=your-confluence-api-token

# GitHub Configuration
GITHUB_TOKEN=your-github-token
GITHUB_ORG=your-organization
```

3. **Build the server:**
```bash
npm run build
```

## Usage with Cursor IDE

Add to your Cursor MCP settings (`~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "ba-workflow": {
      "command": "node",
      "args": ["C:/path/to/MCP Learning/dist/index.js"],
      "env": {
        "JIRA_BASE_URL": "https://your-company.atlassian.net",
        "JIRA_EMAIL": "your-email@company.com",
        "JIRA_API_TOKEN": "your-token"
      }
    }
  }
}
```

## Available Tools

### `generate_system_interaction_doc`
Generates a System Interaction Document for specified services.

**Parameters:**
- `project_key` (required): Jira project key
- `services` (required): Array of service names to analyze
- `include_api_details` (optional): Include API endpoint details

**Example:**
```
Generate a system interaction document for project MYPROJ covering services: user-service, payment-service, notification-service
```

### `analyze_impact`
Performs impact analysis for a proposed change.

**Parameters:**
- `change_description` (required): Description of the change
- `affected_service` (required): Primary service being changed
- `change_type` (optional): Type of change (api_change, database_change, etc.)

**Example:**
```
Analyze the impact of adding a new payment method to the payment-service
```

### `prepare_grooming`
Analyzes backlog for grooming preparation.

**Parameters:**
- `project_key` (required): Jira project key
- `sprint_name` (optional): Sprint to analyze
- `include_tech_debt` (optional): Include tech debt items

**Example:**
```
Prepare grooming for project MYPROJ sprint "Sprint 23"
```

### `search_jira`
Search Jira using JQL.

**Parameters:**
- `jql` (required): JQL query string
- `max_results` (optional): Maximum results to return

### `get_api_schema`
Get OpenAPI schema for a service.

**Parameters:**
- `service_name` (required): Name of the service

### `analyze_dependencies`
Analyze service dependencies from code.

**Parameters:**
- `service_name` (required): Service to analyze
- `depth` (optional): Depth of analysis (1-3)

## Available Resources

- `jira://projects` - List of Jira projects
- `confluence://spaces` - Confluence spaces
- `api://catalog` - API catalog
- `git://repositories` - Git repositories

## Project Structure

```
MCP Learning/
├── src/
│   ├── index.ts              # Main MCP server
│   ├── connectors/           # API connectors
│   │   ├── jira.ts          # Jira integration
│   │   ├── confluence.ts    # Confluence integration
│   │   ├── git.ts           # GitHub/GitLab integration
│   │   └── api-schema.ts    # OpenAPI/Service catalog
│   └── tools/               # BA workflow tools
│       ├── system-interaction-doc.ts
│       ├── impact-analysis.ts
│       └── grooming-prep.ts
├── api-specs/               # Local OpenAPI specs (optional)
├── .env                     # Environment configuration
├── package.json
├── tsconfig.json
└── README.md
```

## Extending the Server

### Adding a New Connector

1. Create a new file in `src/connectors/`
2. Export a class with methods to interact with your data source
3. Import and initialize in `src/index.ts`

### Adding a New Tool

1. Create a new file in `src/tools/`
2. Export an async function that returns formatted results
3. Register the tool in `src/index.ts` under `ListToolsRequestSchema`
4. Add the handler in `CallToolRequestSchema`

## Getting API Tokens

### Jira/Confluence (Atlassian)
1. Go to https://id.atlassian.com/manage-profile/security/api-tokens
2. Create a new API token
3. Use your email + token for authentication

### GitHub
1. Go to https://github.com/settings/tokens
2. Generate a new token with `repo` and `read:org` permissions

### GitLab
1. Go to your GitLab instance → User Settings → Access Tokens
2. Create a token with `api` scope

## Troubleshooting

### "Unable to connect to Jira"
- Verify your `JIRA_BASE_URL` doesn't have a trailing slash
- Confirm your API token is valid
- Check if your IP is allowed (for on-premise instances)

### "No results from Confluence"
- Ensure you have access to the spaces you're searching
- Verify the `CONFLUENCE_BASE_URL` ends with `/wiki`

### "GitHub rate limiting"
- Use a personal access token instead of anonymous access
- Consider implementing caching for frequently accessed data

## Sprint dashboards (HTML)

After `npm install`:

1. **Demo without Jira:** copy `dashboard/data/monopoly-sprint.example.json` to `dashboard/data/monopoly-sprint.json`.
2. **Live Jira data:** configure `.env` (see above), then `npm run dashboard:fetch`.
3. **View:** `npm run dashboard:serve` and open `http://localhost:8765/sprint-dashboard.html` (or `sprint-dashboard-professional.html`). Use **Refresh** on the classic dashboard to re-fetch from Jira (requires the local server).

The file `dashboard/data/monopoly-sprint.json` is **gitignored** so real sprint snapshots are not committed.

## License

MIT
