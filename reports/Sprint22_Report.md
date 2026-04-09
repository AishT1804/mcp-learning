# Sprint Report: Monopoly Sprint 22

**Team:** Monopoly (Board 4626)  
**Project:** BEDROCK  
**Report Date:** March 27, 2026  
**Report Author:** Aishwarya Tayade (BA)

---

## Executive Summary

| Metric | Value |
|--------|-------|
| **Sprint Status** | Active |
| **Sprint Duration** | March 16 - March 30, 2026 (14 days) |
| **Days Elapsed** | 11 days |
| **Days Remaining** | 2 days |
| **Completion Rate** | 53.1% |

### Sprint Health: ⚠️ AT RISK

With only **2 days remaining** and **53.1% completion**, the sprint is at risk. There are **15 items** still in progress or to-do, including **1 blocked item** with **Highest priority**.

---

## Sprint Progress

### Overall Status

| Status | Count | Percentage |
|--------|-------|------------|
| ✅ Done | 17 | 53.1% |
| 🔄 In Progress | 7 | 21.9% |
| 📋 To Do | 7 | 21.9% |
| ⛔ Cancelled | 6 | - |
| 🚫 Blocked | 1 | 3.1% |
| **Total (Active)** | **32** | **100%** |

### By Issue Type

| Type | Total | Done | Remaining |
|------|-------|------|-----------|
| Stories | 3 | 2 | 1 |
| Tasks | 14 | 6 | 8 |
| Bugs | 2 | 0 | 2 |
| Sub-tasks | 15 | 9 | 6 |
| Discovery | 2 | 1 | 1 |
| Epics | 2 | 0 | 2 |

---

## Completed Work (17 items)

### Stories Completed
| Key | Summary | Assignee |
|-----|---------|----------|
| BEDROCK-4050 | Ensure Activation works for Serial Numbers with multiple products | Nic Stronell |
| BEDROCK-4160 | Block ARL activation when product level is lower than subscription | Aishwarya Tayade |
| BEDROCK-4069 | Add Dependabot Dependency check to sTOS worker + api pipelines | Katie Venables |

### Tasks & Sub-tasks Completed
| Key | Summary | Assignee |
|-----|---------|----------|
| BEDROCK-4141 | Fix subscription/features endpoint routing for migrated ARL clients | Tao Zhang |
| BEDROCK-4194 | Spike - Investigate DLQ message deciphering | Mahsa Ranjbar |
| BEDROCK-4189 | Spike - Investigating STOS behavior after failed transaction | Mahsa Ranjbar |
| BEDROCK-4057 | Multi-product Serial Number Test strategy | Aishwarya Tayade |
| BEDROCK-4125 | Multi-product SerialNumbers: Implement Solution Option 2 | Nic Stronell |
| BEDROCK-4029 | Refactor Audit logs to be human readable | Katie Venables |
| BEDROCK-3882 | Ensure sTMS DB naming convention consistency | Katie Venables |
| BEDROCK-3982 | Add/reuse ingress for mini-api authentication | Tao Zhang |
| BEDROCK-3968 | Push Observability | Katie Venables |
| BEDROCK-3967 | Get Code compiling | Nic Stronell |
| BEDROCK-3969 | Decide protection for new sTMS api | Dil Afroz Karim |
| BEDROCK-3975 | Fix broken tests | Nic Stronell |
| BEDROCK-3976 | Re-instate skipped tests | Nic Stronell |
| BEDROCK-4002 | Increase code coverage after refactor | Team |

---

## Remaining Work (15 items)

### 🚨 Critical / High Priority Items

| Key | Summary | Status | Priority | Assignee |
|-----|---------|--------|----------|----------|
| BEDROCK-3966 | Implement Push Model Option 4 | **BLOCKED** | Highest | Nic Stronell |
| BEDROCK-4196 | Investigate E2E timing of sTOS transactions | To Do | Highest | **Unassigned** |
| BEDROCK-4201 | OM received two response for one transaction id | In Testing | Highest | Tao Zhang |

### In Development (2)
| Key | Summary | Assignee |
|-----|---------|----------|
| BEDROCK-4208 | Add script to decipher DLQ messages | Mahsa Ranjbar |
| BEDROCK-4180 | Fix subscriptions/features endpoint routing | Mahsa Ranjbar |

### In Testing (2)
| Key | Summary | Assignee |
|-----|---------|----------|
| BEDROCK-4123 | Planning Test Scenarios - ARL Serial No with multiple CDFGUIDs | Aishwarya Tayade |
| BEDROCK-4201 | OM received two responses for one transaction | Tao Zhang |

### In Analysis (3)
| Key | Summary | Assignee |
|-----|---------|----------|
| BEDROCK-4142 | ARL Migration Data with multiple products code | Dil Afroz Karim |
| BEDROCK-4202 | OM to sTMS message in DLQ | Tao Zhang |
| BEDROCK-3920 | Analysis of Tool to retrigger transactions | Katie Venables |

### To Do (7)
| Key | Summary | Priority | Assignee |
|-----|---------|----------|----------|
| BEDROCK-4196 | Investigate E2E timing of sTOS transactions | Highest | Unassigned |
| BEDROCK-3990 | Return Collab's original error msg to OM | Should | Mahsa Ranjbar |
| BEDROCK-4212 | Fix Log Level in sme-features-api | Could | Mahsa Ranjbar |
| BEDROCK-4204 | Investigate STOS rollback issue | Could | Unassigned |
| BEDROCK-3970 | Clean up old options | Could | Unassigned |
| BEDROCK-4048 | ARL Serial Number Split Management (Epic) | Could | Unassigned |
| BEDROCK-4049 | End-to-End Free Period Experience (Epic) | Could | Unassigned |

---

## Blockers & Risks

### 🚫 Blocked Items

| Key | Summary | Priority | Assignee | Action Required |
|-----|---------|----------|----------|-----------------|
| BEDROCK-3966 | Implement Push Model Option 4 | **Highest** | Nic Stronell | Escalate - identify blocker reason |

### ⚠️ Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| 2 days remaining with 15 items open | Sprint goal at risk | Prioritize highest items, consider carrying over lower priority |
| BEDROCK-4196 (Highest priority) unassigned | Critical work not started | Assign immediately |
| 2 bugs still open | Quality concerns | Prioritize bug fixes |

---

## Team Contributions

| Team Member | Done | In Progress | Total |
|-------------|------|-------------|-------|
| Nic Stronell | 5 | 1 | 6 |
| Katie Venables | 4 | 1 | 5 |
| Tao Zhang | 3 | 2 | 5 |
| Mahsa Ranjbar | 2 | 3 | 5 |
| Aishwarya Tayade | 2 | 1 | 3 |
| Dil Afroz Karim | 1 | 1 | 2 |
| Unassigned | 0 | 5 | 5 |

---

## Recommendations

### Immediate Actions (Next 2 Days)
1. **Escalate BEDROCK-3966** - Blocked item with Highest priority needs immediate attention
2. **Assign BEDROCK-4196** - Highest priority item currently unassigned
3. **Complete BEDROCK-4201** - Bug in testing needs to be closed
4. **Focus on In-Progress items** - Complete items already started before taking new work

### Sprint Carry-Over Candidates
Items likely to carry over to Sprint 23:
- BEDROCK-4048 (Epic - ARL Serial Number Split Management)
- BEDROCK-4049 (Epic - End-to-End Free Period Experience)
- BEDROCK-4204 (Investigate STOS rollback issue)
- BEDROCK-3970 (Clean up old options)

### Process Improvements
- Several items marked as "Unassigned" - ensure all sprint items have owners at sprint start
- Consider breaking down Epics before adding to sprint

---

## Sprint Goal Assessment

| Goal Component | Status |
|----------------|--------|
| Multi-product Serial Number support | ✅ Completed (BEDROCK-4050, 4160) |
| Push Model Implementation | ⚠️ Blocked (BEDROCK-3966) |
| DLQ Investigation | ✅ Completed (BEDROCK-4194, 4189) |
| E2E Testing | 🔄 In Progress (BEDROCK-4123) |

---

*Report generated from Jira data via BA Workflow MCP Server*
