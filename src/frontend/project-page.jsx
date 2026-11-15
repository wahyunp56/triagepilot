// TriagePilot — Jira project page ("Triage Board", UI Kit, render: native).
//
// Backlog health for the whole project: readiness distribution, the issues
// actually ready for sprint planning, the near-misses with their single
// biggest gap, stale issues, and duplicate clusters. Data comes from the
// `getProjectTriage` resolver in src/index.js via `invoke` from @forge/bridge.

import { render, useProductContext, useState, useEffect } from '@forge/ui';
import { invoke } from '@forge/bridge';
import {
  ProjectPage,
  Fragment,
  Text,
  Heading,
  SectionMessage,
  Table,
  Row,
  Cell,
  Button,
  Tabs,
  Tab,
  Link,
  Strong,
  Em,
} from '@forge/ui';

const App = () => {
  const { platformContext } = useProductContext();
  const projectKey = platformContext.projectKey;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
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
  };

  useEffect(async () => {
    await load();
  }, []);

  if (loading && !data) {
    return (
      <Fragment>
        <Text>Loading Triage Board…</Text>
      </Fragment>
    );
  }

  if (error && !data) {
    return (
      <Fragment>
        <SectionMessage title="Triage Board couldn't load" appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
        <Button text="Retry" onClick={load} />
      </Fragment>
    );
  }

  const { summary, readyForSprint, needsWorkTop, stale, duplicateGroups } = data;

  return (
    <Fragment>
      <Heading size="large">Triage Board — {data.projectKey}</Heading>
      <Text>
        <Strong>{summary.ready} ready</Strong> · {summary.needsWork} need work · {summary.notReady} not ready ·{' '}
        {summary.stale} stale · {summary.duplicateGroups} duplicate group(s) — out of {data.totalOpen} open issues
        {data.capped ? ' (showing first 100)' : ''}.
      </Text>
      <Button text="Refresh" onClick={load} isDisabled={loading} />

      <Tabs>
        <Tab label={`Ready for sprint (${summary.ready})`}>
          <Fragment>
            {readyForSprint.length === 0 ? (
              <Text>No issue is sprint-ready yet. Triage the near-misses below to fill the sprint.</Text>
            ) : (
              <Table>
                {readyForSprint.map((item) => (
                  <Row key={item.key}>
                    <Cell>
                      <Link href={item.browseUrl}>{item.key}</Link>
                    </Cell>
                    <Cell>
                      <Text>{item.summary}</Text>
                    </Cell>
                    <Cell>
                      <Text>{item.score}/100</Text>
                    </Cell>
                  </Row>
                ))}
              </Table>
            )}
            <Heading size="small">Near-misses — biggest gap first</Heading>
            {needsWorkTop.length === 0 ? (
              <Text>Nothing in the 50–79 band.</Text>
            ) : (
              <Table>
                {needsWorkTop.map((item) => (
                  <Row key={item.key}>
                    <Cell>
                      <Link href={item.browseUrl}>{item.key}</Link>
                    </Cell>
                    <Cell>
                      <Text>{item.summary}</Text>
                    </Cell>
                    <Cell>
                      <Text>{item.score}/100</Text>
                    </Cell>
                    <Cell>
                      <Text>{item.topGap}</Text>
                    </Cell>
                  </Row>
                ))}
              </Table>
            )}
          </Fragment>
        </Tab>

        <Tab label={`Duplicates (${summary.duplicateGroups})`}>
          <Fragment>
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
              <Em>Clusters are found by title + description similarity (≥45%). Open any issue to see its individual matches in the TriagePilot panel.</Em>
            </Text>
          </Fragment>
        </Tab>

        <Tab label={`Stale (${summary.stale})`}>
          <Fragment>
            {stale.length === 0 ? (
              <Text>Nothing stale — every open issue was touched in the last 30 days.</Text>
            ) : (
              <Table>
                {stale.map((item) => (
                  <Row key={item.key}>
                    <Cell>
                      <Text>{item.key}</Text>
                    </Cell>
                    <Cell>
                      <Text>{item.summary}</Text>
                    </Cell>
                    <Cell>
                      <Text>{item.daysSinceUpdate} days untouched</Text>
                    </Cell>
                    <Cell>
                      <Text>{item.severity}</Text>
                    </Cell>
                  </Row>
                ))}
              </Table>
            )}
            <Text>
              <Em>Stale = open and untouched for 30+ days. Close what is dead, revive what still matters.</Em>
            </Text>
          </Fragment>
        </Tab>
      </Tabs>
    </Fragment>
  );
};

export const run = render(
  <ProjectPage>
    <App />
  </ProjectPage>
);
