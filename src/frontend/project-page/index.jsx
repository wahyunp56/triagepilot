// TriagePilot — Jira project page ("Triage Board", UI Kit 2, @forge/react).
//
// Backlog health for the whole project: readiness distribution, the issues
// actually ready for sprint planning, the near-misses with their single
// biggest gap, stale issues, and duplicate clusters. Data comes from the
// `getProjectTriage` resolver in src/index.js via `invoke` from @forge/bridge.

import React, { useState, useEffect, useCallback } from 'react';
import ForgeReconciler, {
  useProductContext,
  Text,
  Heading,
  SectionMessage,
  DynamicTable,
  Button,
  Tabs,
  TabList,
  Tab,
  TabPanel,
  Link,
  Strong,
  Em,
  Stack,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const issueTable = (items, extraCell) => (
  <DynamicTable
    head={{
      cells: [
        { key: 'key', content: 'Issue' },
        { key: 'summary', content: 'Summary' },
        { key: 'score', content: 'Score' },
        ...(extraCell ? [{ key: 'extra', content: extraCell.head }] : []),
      ],
    }}
    rows={items.map((item) => ({
      key: item.key,
      cells: [
        {
          key: 'key',
          content: item.browseUrl ? (
            <Link href={item.browseUrl}>{item.key}</Link>
          ) : (
            <Text>{item.key}</Text>
          ),
        },
        { key: 'summary', content: <Text>{item.summary}</Text> },
        { key: 'score', content: <Text>{item.score}/100</Text> },
        ...(extraCell
          ? [{ key: 'extra', content: <Text>{extraCell.value(item)}</Text> }]
          : []),
      ],
    }))}
  />
);

const App = () => {
  const context = useProductContext();
  const projectKey =
    context?.extension?.project?.key || context?.extension?.projectKey || null;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!projectKey) return;
    setLoading(true);
    setError(null);
    try {
      const result = await invoke('getProjectTriage', { projectKey });
      setData(result);
    } catch (err) {
      setError(err && err.message ? err.message : 'Failed to load project triage data.');
    } finally {
      setLoading(false);
    }
  }, [projectKey]);

  useEffect(() => {
    load();
  }, [load]);

  if (!projectKey || (loading && !data)) {
    return <Text>Loading Triage Board…</Text>;
  }

  if (error && !data) {
    return (
      <Stack space="space.100">
        <SectionMessage title="Triage Board couldn't load" appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
        <Button onClick={load}>Retry</Button>
      </Stack>
    );
  }

  const { summary, readyForSprint, needsWorkTop, stale, duplicateGroups } = data;

  return (
    <Stack space="space.150">
      <Heading size="large">Triage Board — {data.projectKey}</Heading>
      <Text>
        <Strong>{summary.ready} ready</Strong> · {summary.needsWork} need work ·{' '}
        {summary.notReady} not ready · {summary.stale} stale · {summary.duplicateGroups}{' '}
        duplicate group(s) — out of {data.totalOpen} open issues
        {data.capped ? ' (showing first 100)' : ''}.
      </Text>
      <Button onClick={load} isDisabled={loading}>
        Refresh
      </Button>

      <Tabs id="triage-board-tabs">
        <TabList>
          <Tab>Ready for sprint ({summary.ready})</Tab>
          <Tab>Duplicates ({summary.duplicateGroups})</Tab>
          <Tab>Stale ({summary.stale})</Tab>
        </TabList>

        <TabPanel>
          <Stack space="space.150">
            {readyForSprint.length === 0 ? (
              <Text>
                No issue is sprint-ready yet. Triage the near-misses below to fill the sprint.
              </Text>
            ) : (
              issueTable(readyForSprint)
            )}
            <Heading size="small">Near-misses — biggest gap first</Heading>
            {needsWorkTop.length === 0 ? (
              <Text>Nothing in the 50–79 band.</Text>
            ) : (
              issueTable(needsWorkTop, {
                head: 'Biggest gap',
                value: (item) => item.topGap,
              })
            )}
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.100">
            {duplicateGroups.length === 0 ? (
              <Text>No duplicate clusters found in this project. 🎉</Text>
            ) : (
              duplicateGroups.map((group, i) => (
                <Text key={i}>
                  <Strong>Cluster {i + 1}</Strong> ({Math.round(group.topScore * 100)}% match):{' '}
                  {group.members.join(', ')} — keep one, close the rest as duplicates.
                </Text>
              ))
            )}
            <Text>
              <Em>
                Clusters are found by title + description similarity (≥45%). Open any issue to see
                its individual matches in the TriagePilot panel.
              </Em>
            </Text>
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.100">
            {stale.length === 0 ? (
              <Text>Nothing stale — every open issue was touched in the last 30 days.</Text>
            ) : (
              <DynamicTable
                head={{
                  cells: [
                    { key: 'key', content: 'Issue' },
                    { key: 'summary', content: 'Summary' },
                    { key: 'days', content: 'Untouched' },
                    { key: 'severity', content: 'Severity' },
                  ],
                }}
                rows={stale.map((item) => ({
                  key: item.key,
                  cells: [
                    { key: 'key', content: <Text>{item.key}</Text> },
                    { key: 'summary', content: <Text>{item.summary}</Text> },
                    {
                      key: 'days',
                      content: <Text>{item.daysSinceUpdate} days untouched</Text>,
                    },
                    { key: 'severity', content: <Text>{item.severity}</Text> },
                  ],
                }))}
              />
            )}
            <Text>
              <Em>
                Stale = open and untouched for 30+ days. Close what is dead, revive what still
                matters.
              </Em>
            </Text>
          </Stack>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
