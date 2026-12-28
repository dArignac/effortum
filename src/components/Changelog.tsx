import { Anchor, Table, Title } from "@mantine/core";
import type { ReactNode } from "react";

const changelogEntries = [
  {
    version: "0.25.0",
    description: [
      "Adds Data Cleanup screen to delete tasks and empty projects within a date range (#310).",
    ],
  },
  {
    version: "0.24.1",
    description: ["Hardens the security of the application."],
  },
  {
    version: "0.24.0",
    description: [
      "Adds possibility to move tasks from one project to another in the Tasks page (#130).",
    ],
  },
  {
    version: "0.23.1",
    description: [
      "Fixes missing tasks when navigating to an active running task's date from the active task warning alert (#296).",
    ],
  },
  {
    version: "0.23.0",
    description: [
      "Allows starting a task while another task is running, automatically stopping the active task (#291).",
    ],
  },
  {
    version: "0.22.1",
    description: [
      "Fixes project budget depletion calculation in summary to show cumulative used budget until end date (#270).",
    ],
  },
  {
    version: "0.22.0",
    description: [
      "Adds project budget management page to track budgeted vs. spent hours (#264, #258).",
      "Shows project budget depletion in summary panel and standardizes percentage formatting (#265, #258).",
    ],
  },
  {
    version: "0.21.2",
    description: ["Adds internal code improvements."],
  },
  {
    version: "0.21.1",
    description: [
      "Fixes start time prefill and field reset when manually adding a finished task (#51).",
    ],
  },
  {
    version: "0.21.0",
    description: [
      "Sorts projects and task comments by last used in task entry dropdowns (#128).",
    ],
  },
  {
    version: "0.20.0",
    description: [
      "Shows spent time per project in percent in summary view (optional) (#241, #129).",
    ],
  },
  {
    version: "0.19.0",
    description: [
      "Adds possibility to start a task based on tasks from the currently shown list (#224).",
    ],
  },
  {
    version: "0.18.6",
    description: ["Fixes issue that allowed multiple running tasks (#217)."],
  },
  {
    version: "0.18.5",
    description: [
      "Fixes issue with input field widths in some cases in Chrome on MacOS.",
    ],
  },
  {
    version: "0.18.4",
    description: [
      "Fixes issue that newly added comments not appearing in autocompletion (#173).",
    ],
  },
  {
    version: "0.18.3",
    description: [
      "Fixes issue with not shown task sum including running tasks (#212).",
    ],
  },
  {
    version: "0.18.2",
    description: ["Fixes invalid set start time for new task (#172)."],
  },
  {
    version: "0.18.1",
    description: [
      "Fixes the issue, that the row for adding a new entry was not shown when a completed task was added or a running task was stopped (#203).",
    ],
  },
  {
    version: "0.18.0",
    description: [
      "Adds deletion of projects (with moving or deleting of their tasks) (#156).",
    ],
  },
  {
    version: "0.17.0",
    description: ["Adds spent time for each task to tasks management page."],
  },
  {
    version: "0.16.0",
    description: ["Adds count of tasks in the tasks management page."],
  },
  {
    version: "0.15.0",
    description: ["Adds editing of task comments (#73)."],
  },
  {
    version: "0.14.0",
    description: ["Shows sum of project hours in project page."],
  },
  {
    version: "0.13.2",
    description: [
      "Fixes issue with passing end time as start time for new entry.",
    ],
  },
  {
    version: "0.13.1",
    description: [
      "Improves data loading performance (#131).",
      "Fixes layout issue in project edit page.",
      "Clicking the 'Effortum' title takes the user to the 'Collect Times' page.",
    ],
  },
  {
    version: "0.13.0",
    description: ["Adds editing of project names (#72)."],
  },
  {
    version: "0.12.0",
    description: [
      "Adds sum of tasks including the currently running task (#117).",
    ],
  },
  {
    version: "0.11.3",
    description: [
      "Improved database structure (#49). Existing data is migrated automatically. Older backups are migrated automatically during import.",
    ],
  },
  {
    version: "0.11.2",
    description: ["Software library dependencies updated."],
  },
  {
    version: "0.11.1",
    description: ["Software library dependencies updated."],
  },
  {
    version: "0.11.0",
    description: [
      'Rounds the times to the nearest 5 minutes when the setting is enabled. This can be configured in the "Settings" view.',
      'Renames "Overtime Settings" to "Settings" and creates the new settings page.',
      "Layout of changelog has been improved for multiple entries.",
      "Software library dependencies have been updated.",
    ],
  },
  {
    version: "0.10.2",
    description: ["Software library dependencies updated."],
  },
  {
    version: "0.10.1",
    description: ["Software library dependencies updated."],
  },
  {
    version: "0.10.0",
    description: ["The changelog view was added."],
  },
  {
    version: "0.9.2",
    description: [
      "Technical: Adds db table for settings only.",
      "This is to evaluate if we run into database migration issues (#3).",
    ],
  },
  {
    version: "0.9.1",
    description: ["Software library dependencies updated."],
  },
  {
    version: "0.9.0",
    description: ["Adds grouping of tasks by comment for spent hours summary."],
  },
  {
    version: "0.8.1",
    description: [
      "Improves the layout for longer project and task names and adds a per-project total row in the Summary view.",
    ],
  },
  { version: "0.8.0", description: ["Adds overtime storage."] },
  {
    version: "0.7.1",
    description: ["Updates dependencies to latest versions."],
  },
  { version: "0.7.0", description: ["Adds basic layout and navigation."] },
  { version: "0.6.2", description: ["Updates packages to latest versions."] },
];

export const VERSION = changelogEntries[0].version;

const issuePattern = /#(\d+)/g;

export function renderDescription(description: string) {
  const parts: ReactNode[] = [];
  let lastIndex = 0;

  for (const match of description.matchAll(issuePattern)) {
    const [fullMatch, issueId] = match;
    const startIndex = match.index ?? 0;
    const endIndex = startIndex + fullMatch.length;

    if (startIndex > lastIndex) {
      parts.push(description.slice(lastIndex, startIndex));
    }

    parts.push(
      <Anchor
        key={`issue-${issueId}-${startIndex}`}
        href={`https://github.com/darignac/effortum/issues/${issueId}`}
        target="_blank"
        rel="noreferrer noopener"
        size="sm"
      >
        {fullMatch}
      </Anchor>,
    );

    lastIndex = endIndex;
  }

  if (lastIndex < description.length) {
    parts.push(description.slice(lastIndex));
  }

  return parts.length > 0 ? parts : description;
}

export function renderDescriptionLines(descriptionLines: string[]) {
  return (
    <ul style={{ margin: 0, paddingInlineStart: "0", listStyleType: "none" }}>
      {descriptionLines.map((line, index) => (
        <li key={`${index}-${line}`}>{renderDescription(line)}</li>
      ))}
    </ul>
  );
}

export function Changelog() {
  const rows = changelogEntries.map((element) => (
    <Table.Tr key={element.version}>
      <Table.Td valign="top">{element.version}</Table.Td>
      <Table.Td>{renderDescriptionLines(element.description)}</Table.Td>
    </Table.Tr>
  ));

  return (
    <>
      <Title order={3} mb={20}>
        Changelog
      </Title>
      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Version</Table.Th>
            <Table.Th>Description</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>{rows}</Table.Tbody>
      </Table>
    </>
  );
}
