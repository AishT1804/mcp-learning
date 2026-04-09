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

interface ImpactAnalysisParams {
  change_description: string;
  affected_service: string;
  change_type?: string;
}

export async function analyzeImpact(
  params: ImpactAnalysisParams,
  connectors: Connectors
): Promise<string> {
  const { change_description, affected_service, change_type = "feature_addition" } = params;

  const sections: string[] = [];

  // Header
  sections.push(`# Impact Analysis Report`);
  sections.push("");
  sections.push(`**Change Description:** ${change_description}`);
  sections.push(`**Primary Service:** ${affected_service}`);
  sections.push(`**Change Type:** ${change_type}`);
  sections.push(`**Analysis Date:** ${new Date().toISOString()}`);
  sections.push("");

  // Risk Assessment
  sections.push(`## Risk Assessment Summary`);
  sections.push("");
  
  const riskScore = await calculateRiskScore(params, connectors);
  sections.push(`| Risk Factor | Score | Assessment |`);
  sections.push(`|-------------|-------|------------|`);
  sections.push(`| Service Dependencies | ${riskScore.dependencies}/5 | ${getRiskLabel(riskScore.dependencies)} |`);
  sections.push(`| API Changes | ${riskScore.apiChanges}/5 | ${getRiskLabel(riskScore.apiChanges)} |`);
  sections.push(`| Data Impact | ${riskScore.dataImpact}/5 | ${getRiskLabel(riskScore.dataImpact)} |`);
  sections.push(`| Test Coverage | ${riskScore.testCoverage}/5 | ${getRiskLabel(riskScore.testCoverage)} |`);
  sections.push(`| **Overall Risk** | **${riskScore.overall}/5** | **${getRiskLabel(riskScore.overall)}** |`);
  sections.push("");

  // 1. Affected APIs
  sections.push(`## 1. Affected APIs`);
  sections.push("");

  const schema = await connectors.apiSchema.getSchema(affected_service);
  if (schema) {
    const affectedEndpoints = schema.endpoints.filter((ep) =>
      ep.summary.toLowerCase().includes(change_description.toLowerCase()) ||
      ep.path.toLowerCase().includes(change_description.toLowerCase())
    );

    if (affectedEndpoints.length > 0) {
      sections.push(`### Directly Affected Endpoints`);
      sections.push("");
      sections.push(`| Method | Endpoint | Description |`);
      sections.push(`|--------|----------|-------------|`);
      for (const ep of affectedEndpoints) {
        sections.push(`| ${ep.method} | ${ep.path} | ${ep.summary} |`);
      }
      sections.push("");
    }

    sections.push(`### All ${affected_service} Endpoints (Potentially Affected)`);
    sections.push("");
    sections.push(`Total endpoints: ${schema.endpoints.length}`);
    sections.push("");
  }

  // 2. Impacted Services
  sections.push(`## 2. Impacted Services`);
  sections.push("");

  const dependencies = await connectors.git.analyzeDependencies(affected_service, 2);
  const apiDeps = await connectors.apiSchema.getServiceDependencies(affected_service);

  sections.push(`### Upstream Services (Dependencies)`);
  const upstreamServices = [...new Set([...dependencies.dependencies, ...apiDeps.upstream])];
  if (upstreamServices.length > 0) {
    for (const service of upstreamServices) {
      sections.push(`- **${service}** - May be affected if interfaces change`);
    }
  } else {
    sections.push(`- No upstream dependencies identified`);
  }
  sections.push("");

  sections.push(`### Downstream Services (Dependents) - HIGH PRIORITY`);
  const downstreamServices = [...new Set([...dependencies.dependents, ...apiDeps.downstream])];
  if (downstreamServices.length > 0) {
    for (const service of downstreamServices) {
      sections.push(`- **${service}** - Will be impacted by changes to ${affected_service}`);
    }
  } else {
    sections.push(`- No downstream dependents identified`);
  }
  sections.push("");

  // 3. Related Jira Tickets
  sections.push(`## 3. Related Jira Tickets`);
  sections.push("");

  const relatedTickets = await connectors.jira.getRelatedTickets(affected_service);
  const changeRelatedTickets = await connectors.jira.searchTickets(
    `text ~ "${change_description}" ORDER BY updated DESC`,
    20
  );

  const allTickets = [...relatedTickets, ...changeRelatedTickets];
  const uniqueTickets = Array.from(
    new Map(allTickets.map((t) => [t.key, t])).values()
  );

  if (uniqueTickets.length > 0) {
    sections.push(`### Tickets That May Need Review`);
    sections.push("");
    sections.push(`| Key | Summary | Status | Priority |`);
    sections.push(`|-----|---------|--------|----------|`);
    for (const ticket of uniqueTickets.slice(0, 15)) {
      sections.push(`| ${ticket.key} | ${ticket.summary.substring(0, 50)}... | ${ticket.status} | ${ticket.priority} |`);
    }
    sections.push("");
  }

  // 4. Downstream Systems
  sections.push(`## 4. Downstream Systems Impact`);
  sections.push("");

  sections.push(`### System Integration Points`);
  sections.push("");
  sections.push(`Based on the analysis, the following systems may be affected:`);
  sections.push("");

  for (const downstream of downstreamServices) {
    const downstreamDeps = await connectors.apiSchema.getServiceDependencies(downstream);
    sections.push(`#### ${downstream}`);
    sections.push(`- **Integration Type:** API Consumer`);
    sections.push(`- **Impact Level:** High - Direct dependency on ${affected_service}`);
    if (downstreamDeps.downstream.length > 0) {
      sections.push(`- **Cascading Impact:** ${downstreamDeps.downstream.join(", ")}`);
    }
    sections.push("");
  }

  // 5. Test Cases
  sections.push(`## 5. Test Case Recommendations`);
  sections.push("");

  sections.push(`### Required Testing`);
  sections.push("");
  sections.push(`Based on the impact analysis, the following test areas should be covered:`);
  sections.push("");
  sections.push(`| Test Area | Priority | Description |`);
  sections.push(`|-----------|----------|-------------|`);
  sections.push(`| Unit Tests | High | Test modified components in ${affected_service} |`);
  
  if (schema && schema.endpoints.length > 0) {
    sections.push(`| API Contract Tests | High | Verify API contracts remain compatible |`);
  }
  
  if (downstreamServices.length > 0) {
    sections.push(`| Integration Tests | Critical | Test integration with ${downstreamServices.join(", ")} |`);
  }
  
  sections.push(`| Regression Tests | High | Full regression suite for ${affected_service} |`);
  sections.push(`| Performance Tests | Medium | Verify no performance degradation |`);
  sections.push("");

  // 6. Recommendations
  sections.push(`## 6. Recommendations`);
  sections.push("");

  sections.push(`### Pre-Implementation`);
  sections.push(`- [ ] Review this impact analysis with the team`);
  sections.push(`- [ ] Notify owners of affected downstream services`);
  sections.push(`- [ ] Update relevant Jira tickets with impact assessment`);
  sections.push(`- [ ] Schedule integration testing with dependent teams`);
  sections.push("");

  sections.push(`### During Implementation`);
  sections.push(`- [ ] Implement changes in ${affected_service}`);
  sections.push(`- [ ] Update API documentation if endpoints change`);
  sections.push(`- [ ] Add/update unit tests`);
  sections.push(`- [ ] Add/update integration tests`);
  sections.push("");

  sections.push(`### Post-Implementation`);
  sections.push(`- [ ] Run full regression test suite`);
  sections.push(`- [ ] Verify dependent services still function correctly`);
  sections.push(`- [ ] Monitor logs and metrics after deployment`);
  sections.push(`- [ ] Update system documentation`);
  sections.push("");

  return sections.join("\n");
}

interface RiskScore {
  dependencies: number;
  apiChanges: number;
  dataImpact: number;
  testCoverage: number;
  overall: number;
}

async function calculateRiskScore(
  params: ImpactAnalysisParams,
  connectors: Connectors
): Promise<RiskScore> {
  const dependencies = await connectors.git.analyzeDependencies(params.affected_service);
  const apiDeps = await connectors.apiSchema.getServiceDependencies(params.affected_service);

  const totalDependents = dependencies.dependents.length + apiDeps.downstream.length;
  
  const dependencyScore = Math.min(5, Math.ceil(totalDependents / 2));
  
  const apiChangeScore = params.change_type === "api_change" ? 4 : 
                         params.change_type === "database_change" ? 4 : 2;
  
  const dataImpactScore = params.change_type === "database_change" ? 5 : 
                          params.change_type === "api_change" ? 3 : 2;
  
  const testCoverageScore = 3; // Default medium - would need actual test coverage data

  const overall = Math.ceil(
    (dependencyScore + apiChangeScore + dataImpactScore + testCoverageScore) / 4
  );

  return {
    dependencies: dependencyScore,
    apiChanges: apiChangeScore,
    dataImpact: dataImpactScore,
    testCoverage: testCoverageScore,
    overall,
  };
}

function getRiskLabel(score: number): string {
  if (score <= 1) return "Low";
  if (score <= 2) return "Low-Medium";
  if (score <= 3) return "Medium";
  if (score <= 4) return "Medium-High";
  return "High";
}
