import { JiraConnector } from "../connectors/jira.js";

interface Connectors {
  jira: JiraConnector;
}

interface GroomingPrepParams {
  project_key: string;
  sprint_name?: string;
  include_tech_debt?: boolean;
}

interface BacklogIssue {
  key: string;
  summary: string;
  description: string;
  status: string;
  priority: string;
  labels: string[];
  acceptanceCriteria?: string;
  storyPoints?: number;
  linkedIssues: Array<{ key: string; type: string; summary: string }>;
}

interface GroomingIssue {
  issue: BacklogIssue;
  problems: string[];
  severity: "high" | "medium" | "low";
}

export async function prepareGrooming(
  params: GroomingPrepParams,
  connectors: Connectors
): Promise<string> {
  const { project_key, sprint_name, include_tech_debt = true } = params;

  const backlogItems = await connectors.jira.getBacklogItems(project_key, sprint_name);

  const sections: string[] = [];

  // Header
  sections.push(`# Grooming Preparation Report`);
  sections.push("");
  sections.push(`**Project:** ${project_key}`);
  sections.push(`**Sprint:** ${sprint_name || "Backlog (Unscheduled)"}`);
  sections.push(`**Generated:** ${new Date().toISOString()}`);
  sections.push(`**Total Items Analyzed:** ${backlogItems.length}`);
  sections.push("");

  // Executive Summary
  const duplicates = findDuplicates(backlogItems);
  const missingAC = findMissingAcceptanceCriteria(backlogItems);
  const unclearScope = findUnclearScope(backlogItems);
  const conflicts = findConflicts(backlogItems);
  const dependencies = findDependencies(backlogItems);

  const totalIssues = duplicates.length + missingAC.length + unclearScope.length + 
                      conflicts.length + dependencies.length;

  sections.push(`## Executive Summary`);
  sections.push("");
  sections.push(`| Issue Type | Count | Severity |`);
  sections.push(`|------------|-------|----------|`);
  sections.push(`| Potential Duplicates | ${duplicates.length} | ${getSeverityEmoji(duplicates.length, 3)} |`);
  sections.push(`| Missing Acceptance Criteria | ${missingAC.length} | ${getSeverityEmoji(missingAC.length, 5)} |`);
  sections.push(`| Unclear Scope | ${unclearScope.length} | ${getSeverityEmoji(unclearScope.length, 3)} |`);
  sections.push(`| Conflicting Tickets | ${conflicts.length} | ${getSeverityEmoji(conflicts.length, 2)} |`);
  sections.push(`| Technical Dependencies | ${dependencies.length} | ${getSeverityEmoji(dependencies.length, 5)} |`);
  sections.push("");
  sections.push(`**Total Issues Found:** ${totalIssues}`);
  sections.push(`**Readiness Score:** ${calculateReadinessScore(backlogItems, totalIssues)}%`);
  sections.push("");

  // 1. Duplicate Stories
  sections.push(`## 1. Potential Duplicate Stories`);
  sections.push("");

  if (duplicates.length > 0) {
    sections.push(`The following stories appear to be duplicates or very similar:`);
    sections.push("");
    for (const group of duplicates) {
      sections.push(`### Duplicate Group`);
      sections.push("");
      for (const item of group) {
        sections.push(`- **${item.key}:** ${item.summary}`);
      }
      sections.push("");
      sections.push(`**Recommendation:** Review and consolidate these tickets or differentiate their scope.`);
      sections.push("");
    }
  } else {
    sections.push(`No duplicate stories detected.`);
    sections.push("");
  }

  // 2. Missing Acceptance Criteria
  sections.push(`## 2. Missing Acceptance Criteria`);
  sections.push("");

  if (missingAC.length > 0) {
    sections.push(`The following stories are missing acceptance criteria:`);
    sections.push("");
    sections.push(`| Key | Summary | Priority | Action Needed |`);
    sections.push(`|-----|---------|----------|---------------|`);
    for (const item of missingAC) {
      sections.push(`| ${item.key} | ${item.summary.substring(0, 40)}... | ${item.priority} | Add AC before grooming |`);
    }
    sections.push("");
    sections.push(`**Impact:** Stories without acceptance criteria cannot be properly estimated or understood.`);
    sections.push("");
  } else {
    sections.push(`All stories have acceptance criteria defined.`);
    sections.push("");
  }

  // 3. Unclear Scope
  sections.push(`## 3. Unclear Scope`);
  sections.push("");

  if (unclearScope.length > 0) {
    sections.push(`The following stories have unclear or ambiguous scope:`);
    sections.push("");
    for (const item of unclearScope) {
      sections.push(`### ${item.issue.key}: ${item.issue.summary}`);
      sections.push("");
      sections.push(`**Issues Detected:**`);
      for (const problem of item.problems) {
        sections.push(`- ${problem}`);
      }
      sections.push("");
      sections.push(`**Recommendation:** Clarify scope with Product Owner before grooming.`);
      sections.push("");
    }
  } else {
    sections.push(`All stories have clear scope definitions.`);
    sections.push("");
  }

  // 4. Conflicting Tickets
  sections.push(`## 4. Conflicting Tickets`);
  sections.push("");

  if (conflicts.length > 0) {
    sections.push(`The following tickets may have conflicting requirements:`);
    sections.push("");
    for (const conflict of conflicts) {
      sections.push(`### Conflict: ${conflict.ticket1.key} vs ${conflict.ticket2.key}`);
      sections.push("");
      sections.push(`- **${conflict.ticket1.key}:** ${conflict.ticket1.summary}`);
      sections.push(`- **${conflict.ticket2.key}:** ${conflict.ticket2.summary}`);
      sections.push("");
      sections.push(`**Conflict Type:** ${conflict.type}`);
      sections.push(`**Recommendation:** ${conflict.recommendation}`);
      sections.push("");
    }
  } else {
    sections.push(`No conflicting tickets detected.`);
    sections.push("");
  }

  // 5. Technical Dependencies
  sections.push(`## 5. Technical Dependencies`);
  sections.push("");

  if (dependencies.length > 0) {
    sections.push(`The following tickets have technical dependencies that should be addressed:`);
    sections.push("");
    sections.push(`| Ticket | Depends On | Dependency Type |`);
    sections.push(`|--------|------------|-----------------|`);
    for (const dep of dependencies) {
      sections.push(`| ${dep.ticket} | ${dep.dependsOn} | ${dep.type} |`);
    }
    sections.push("");
    sections.push(`**Recommendation:** Ensure dependencies are scheduled before dependent tickets.`);
    sections.push("");
  } else {
    sections.push(`No blocking technical dependencies detected.`);
    sections.push("");
  }

  // 6. Grooming Checklist
  sections.push(`## 6. Pre-Grooming Checklist`);
  sections.push("");
  sections.push(`### Must Address Before Grooming`);
  sections.push("");
  
  const mustAddress: string[] = [];
  if (missingAC.length > 0) {
    mustAddress.push(`- [ ] Add acceptance criteria to ${missingAC.length} stories`);
  }
  if (unclearScope.length > 0) {
    mustAddress.push(`- [ ] Clarify scope for ${unclearScope.length} stories`);
  }
  if (duplicates.length > 0) {
    mustAddress.push(`- [ ] Review ${duplicates.length} potential duplicate groups`);
  }
  if (conflicts.length > 0) {
    mustAddress.push(`- [ ] Resolve ${conflicts.length} conflicting tickets`);
  }

  if (mustAddress.length > 0) {
    sections.push(...mustAddress);
  } else {
    sections.push(`All critical items addressed!`);
  }
  sections.push("");

  sections.push(`### Discussion Topics for Grooming`);
  sections.push("");
  if (dependencies.length > 0) {
    sections.push(`- [ ] Review technical dependencies and ordering`);
  }
  sections.push(`- [ ] Estimate all unestimated stories`);
  sections.push(`- [ ] Prioritize backlog items`);
  sections.push(`- [ ] Identify stories ready for sprint`);
  sections.push("");

  // 7. Stories Ready for Grooming
  sections.push(`## 7. Stories Ready for Grooming`);
  sections.push("");

  const readyStories = backlogItems.filter((item) => {
    const hasMissingAC = missingAC.some((m) => m.key === item.key);
    const hasUnclearScope = unclearScope.some((u) => u.issue.key === item.key);
    return !hasMissingAC && !hasUnclearScope;
  });

  if (readyStories.length > 0) {
    sections.push(`The following ${readyStories.length} stories are ready for estimation:`);
    sections.push("");
    sections.push(`| Key | Summary | Priority | Labels |`);
    sections.push(`|-----|---------|----------|--------|`);
    for (const story of readyStories.slice(0, 20)) {
      sections.push(`| ${story.key} | ${story.summary.substring(0, 40)}... | ${story.priority} | ${story.labels.join(", ") || "-"} |`);
    }
    if (readyStories.length > 20) {
      sections.push(`| ... | (${readyStories.length - 20} more stories) | ... | ... |`);
    }
  } else {
    sections.push(`No stories are currently ready for grooming. Address the issues above first.`);
  }
  sections.push("");

  return sections.join("\n");
}

function findDuplicates(items: BacklogIssue[]): BacklogIssue[][] {
  const duplicateGroups: BacklogIssue[][] = [];
  const processed = new Set<string>();

  for (const item of items) {
    if (processed.has(item.key)) continue;

    const similar = items.filter((other) => {
      if (other.key === item.key || processed.has(other.key)) return false;
      return calculateSimilarity(item.summary, other.summary) > 0.7;
    });

    if (similar.length > 0) {
      duplicateGroups.push([item, ...similar]);
      processed.add(item.key);
      similar.forEach((s) => processed.add(s.key));
    }
  }

  return duplicateGroups;
}

function findMissingAcceptanceCriteria(items: BacklogIssue[]): BacklogIssue[] {
  return items.filter((item) => {
    const ac = item.acceptanceCriteria || "";
    return ac.trim().length < 20; // Less than 20 chars is likely empty or insufficient
  });
}

function findUnclearScope(items: BacklogIssue[]): GroomingIssue[] {
  const issues: GroomingIssue[] = [];

  for (const item of items) {
    const problems: string[] = [];

    // Check for vague language
    const vagueTerms = ["maybe", "possibly", "might", "could", "should consider", "tbd", "todo"];
    for (const term of vagueTerms) {
      if (item.summary.toLowerCase().includes(term) || 
          (item.description || "").toLowerCase().includes(term)) {
        problems.push(`Contains vague term: "${term}"`);
      }
    }

    // Check for very short description
    if (!item.description || item.description.length < 50) {
      problems.push("Description is too short or missing");
    }

    // Check for missing components/labels
    if (item.labels.length === 0) {
      problems.push("No labels assigned - may need categorization");
    }

    if (problems.length > 0) {
      issues.push({
        issue: item,
        problems,
        severity: problems.length > 2 ? "high" : problems.length > 1 ? "medium" : "low",
      });
    }
  }

  return issues;
}

interface Conflict {
  ticket1: BacklogIssue;
  ticket2: BacklogIssue;
  type: string;
  recommendation: string;
}

function findConflicts(items: BacklogIssue[]): Conflict[] {
  const conflicts: Conflict[] = [];

  // Check for tickets that mention similar features but have different approaches
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const item1 = items[i];
      const item2 = items[j];

      // Check if both tickets affect the same component but have different goals
      const sharedLabels = item1.labels.filter((l) => item2.labels.includes(l));
      
      if (sharedLabels.length > 0 && calculateSimilarity(item1.summary, item2.summary) > 0.4) {
        const text1 = (item1.summary + " " + item1.description).toLowerCase();
        const text2 = (item2.summary + " " + item2.description).toLowerCase();

        // Check for conflicting actions
        const addPattern = /add|create|implement|new/;
        const removePattern = /remove|delete|deprecate|disable/;

        if ((addPattern.test(text1) && removePattern.test(text2)) ||
            (removePattern.test(text1) && addPattern.test(text2))) {
          conflicts.push({
            ticket1: item1,
            ticket2: item2,
            type: "Conflicting Actions",
            recommendation: "Clarify which approach should be taken and close/defer the other ticket",
          });
        }
      }
    }
  }

  return conflicts;
}

interface Dependency {
  ticket: string;
  dependsOn: string;
  type: string;
}

function findDependencies(items: BacklogIssue[]): Dependency[] {
  const dependencies: Dependency[] = [];

  for (const item of items) {
    // Check linked issues
    for (const link of item.linkedIssues) {
      if (link.type.toLowerCase().includes("block") || 
          link.type.toLowerCase().includes("depend")) {
        dependencies.push({
          ticket: item.key,
          dependsOn: link.key,
          type: link.type,
        });
      }
    }

    // Check for "depends on" or "blocked by" in description
    const descLower = (item.description || "").toLowerCase();
    const summaryLower = item.summary.toLowerCase();
    
    if (descLower.includes("depends on") || descLower.includes("blocked by") ||
        summaryLower.includes("after") || summaryLower.includes("requires")) {
      // Try to extract ticket key
      const keyPattern = /[A-Z]+-\d+/g;
      const matches = (item.description || "").match(keyPattern);
      if (matches) {
        for (const match of matches) {
          if (match !== item.key) {
            dependencies.push({
              ticket: item.key,
              dependsOn: match,
              type: "Mentioned in description",
            });
          }
        }
      }
    }
  }

  return dependencies;
}

function calculateSimilarity(str1: string, str2: string): number {
  const words1 = str1.toLowerCase().split(/\s+/);
  const words2 = str2.toLowerCase().split(/\s+/);
  
  const set1 = new Set(words1);
  const set2 = new Set(words2);
  
  const intersection = new Set([...set1].filter((x) => set2.has(x)));
  const union = new Set([...set1, ...set2]);
  
  return intersection.size / union.size;
}

function getSeverityEmoji(count: number, threshold: number): string {
  if (count === 0) return "Low";
  if (count <= threshold) return "Medium";
  return "High";
}

function calculateReadinessScore(items: BacklogIssue[], issueCount: number): number {
  if (items.length === 0) return 100;
  const issueRatio = issueCount / items.length;
  return Math.max(0, Math.round((1 - issueRatio) * 100));
}
