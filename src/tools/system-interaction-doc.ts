import { JiraConnector } from "../connectors/jira.js";
import { ConfluenceConnector } from "../connectors/confluence.js";
import { GitConnector } from "../connectors/git.js";
import { ApiSchemaConnector } from "../connectors/api-schema.js";

interface Connectors {
  jira: JiraConnector;
  confluence: ConfluenceConnector;
  git: GitConnector;
  apiSchema: ApiSchemaConnector;
}

interface SystemInteractionDocParams {
  project_key: string;
  services: string[];
  include_api_details?: boolean;
}

export async function generateSystemInteractionDoc(
  params: SystemInteractionDocParams,
  connectors: Connectors
): Promise<string> {
  const { project_key, services, include_api_details = true } = params;

  const sections: string[] = [];

  // Header
  sections.push(`# System Interaction Document`);
  sections.push(`**Project:** ${project_key}`);
  sections.push(`**Generated:** ${new Date().toISOString()}`);
  sections.push(`**Services Analyzed:** ${services.join(", ")}`);
  sections.push("");

  // 1. Executive Summary
  sections.push(`## 1. Executive Summary`);
  sections.push("");
  sections.push(`This document describes the system interactions between the following services:`);
  for (const service of services) {
    sections.push(`- ${service}`);
  }
  sections.push("");

  // 2. Architecture Overview
  sections.push(`## 2. Architecture Overview`);
  sections.push("");

  for (const service of services) {
    const diagrams = await connectors.confluence.getArchitectureDiagrams(service);
    if (diagrams.length > 0) {
      sections.push(`### ${service} Architecture`);
      for (const diagram of diagrams) {
        sections.push(`- [${diagram.title}](${diagram.url})`);
        sections.push(`  Last updated: ${diagram.lastModified}`);
      }
      sections.push("");
    }
  }

  // 3. Service Dependencies
  sections.push(`## 3. Service Dependencies`);
  sections.push("");

  for (const service of services) {
    const deps = await connectors.git.analyzeDependencies(service);
    const apiDeps = await connectors.apiSchema.getServiceDependencies(service);

    sections.push(`### ${service}`);
    sections.push("");
    sections.push(`**Upstream Dependencies (services this depends on):**`);
    const upstream = [...new Set([...deps.dependencies, ...apiDeps.upstream])];
    if (upstream.length > 0) {
      for (const dep of upstream) {
        sections.push(`- ${dep}`);
      }
    } else {
      sections.push(`- None identified`);
    }
    sections.push("");

    sections.push(`**Downstream Dependencies (services that depend on this):**`);
    const downstream = [...new Set([...deps.dependents, ...apiDeps.downstream])];
    if (downstream.length > 0) {
      for (const dep of downstream) {
        sections.push(`- ${dep}`);
      }
    } else {
      sections.push(`- None identified`);
    }
    sections.push("");
  }

  // 4. API Interactions
  if (include_api_details) {
    sections.push(`## 4. API Interactions`);
    sections.push("");

    for (const service of services) {
      const schema = await connectors.apiSchema.getSchema(service);
      if (schema) {
        sections.push(`### ${service} API`);
        sections.push(`**Version:** ${schema.version}`);
        sections.push(`**Base URL:** ${schema.baseUrl}`);
        sections.push("");

        sections.push(`| Method | Endpoint | Description |`);
        sections.push(`|--------|----------|-------------|`);
        for (const endpoint of schema.endpoints.slice(0, 20)) {
          sections.push(`| ${endpoint.method} | ${endpoint.path} | ${endpoint.summary} |`);
        }
        if (schema.endpoints.length > 20) {
          sections.push(`| ... | ... | (${schema.endpoints.length - 20} more endpoints) |`);
        }
        sections.push("");
      }
    }
  }

  // 5. Data Flow
  sections.push(`## 5. Data Flow`);
  sections.push("");
  sections.push(`### Service Communication Patterns`);
  sections.push("");
  sections.push("```");
  sections.push(generateDataFlowDiagram(services));
  sections.push("```");
  sections.push("");

  // 6. Related Documentation
  sections.push(`## 6. Related Documentation`);
  sections.push("");

  for (const service of services) {
    const docs = await connectors.confluence.getServiceDocumentation(service);
    if (docs.length > 0) {
      sections.push(`### ${service}`);
      for (const doc of docs.slice(0, 5)) {
        sections.push(`- [${doc.title}](${doc.url})`);
      }
      sections.push("");
    }
  }

  // 7. Related Jira Items
  sections.push(`## 7. Related Jira Items`);
  sections.push("");

  for (const service of services) {
    const tickets = await connectors.jira.getRelatedTickets(service);
    if (tickets.length > 0) {
      sections.push(`### ${service} Related Tickets`);
      sections.push("");
      sections.push(`| Key | Summary | Status |`);
      sections.push(`|-----|---------|--------|`);
      for (const ticket of tickets.slice(0, 10)) {
        sections.push(`| ${ticket.key} | ${ticket.summary} | ${ticket.status} |`);
      }
      sections.push("");
    }
  }

  return sections.join("\n");
}

function generateDataFlowDiagram(services: string[]): string {
  const lines: string[] = [];
  lines.push("┌─────────────────────────────────────────┐");
  lines.push("│           System Interaction            │");
  lines.push("└─────────────────────────────────────────┘");
  lines.push("");

  for (let i = 0; i < services.length; i++) {
    const service = services[i];
    lines.push(`    ┌─────────────────────┐`);
    lines.push(`    │  ${service.padEnd(17)}  │`);
    lines.push(`    └─────────────────────┘`);
    if (i < services.length - 1) {
      lines.push(`              │`);
      lines.push(`              ▼`);
    }
  }

  return lines.join("\n");
}
