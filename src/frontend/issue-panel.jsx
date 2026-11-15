// TriagePilot — Jira issue panel (UI Kit, render: native).
//
// Shows, for the issue being viewed:
//   * Sprint-readiness score (0-100) with an explainable factor breakdown
//   * Likely duplicates in the same project
//   * Stale-issue flag
//   * Assignee workload from Teamwork Graph (best-effort; degrades gracefully)
//   * One-click "Mark triage-ready" (adds the label + posts the triage summary)
//
// All data comes from the `getIssueTriage` / `applyTriage` resolvers in
// src/index.js via `invoke` from @forge/bridge.

import { render, useProductContext, useState, useEffect } from '@forge/ui';
import { invoke } from '@forge/bridge';
import {
  IssuePanel,
  Fragment,
  Text,
  Heading,
  SectionMessage,
  Table,
  Row,
  Cell,
  Button,
  ButtonSet,
  StatusLozenge,
  Link,
  Strong,
  Em,
} from '@forge/ui';

const BAND_APPEARANCE = {
  Ready: 'success',
  'Needs work': 'inprogress',
  'Not ready': 'removed',
};

const App = () => {
  const { platformContext } = useProductContext();
  const issueKey = platformContext.issueKey;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionState, setActionState] = useState('idle'); // idle | busy | done | failed

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await invoke('getIssueTriage', { issueKey });
      setData(result);
    } catch (err) {
      setError(err && err.message ? err.message : 'Failed to load triage data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(async () => {
    await load();
  }, []);

  const markReady = async () => {
    setActionState('busy');
    try {
      await invoke('applyTriage', { issueKey });
      setActionState('done');
      await load();
    } catch (err) {
      setActionState('failed');
    }
  };

  if (loading && !data) {
    return (
      <Fragment>
        <Text>Loading TriagePilot…</Text>
      </Fragment>
    );
  }

  if (error && !data) {
    return (
      <Fragment>
        <SectionMessage title="TriagePilot couldn't load" appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
        <Button text="Retry" onClick={load} />
      </Fragment>
    );
  }

  const { readiness, staleness, duplicates, workload } = data;

  return (
    <Fragment>
      <Heading size="medium">
        TriagePilot — {readiness.score}/100 · {readiness.band}
      </Heading>
      <StatusLozenge text={readiness.band} appearance={BAND_APPEARANCE[readiness.band] || 'default'} />
      <Text>
        {readiness.band === 'Ready'
          ? 'This issue is ready for sprint planning — a developer can pick it up as-is.'
          : readiness.band === 'Needs work'
            ? 'Almost there. Fix the gaps below and this issue is sprint-ready.'
            : 'Not ready for sprint planning yet — the gaps below block a clean handoff.'}
      </Text>

      {staleness.stale && (
        <SectionMessage title={`Stale issue — untouched for ${staleness.daysSinceUpdate} days`} appearance="warning">
          <Text>{staleness.reason}</Text>
        </SectionMessage>
      )}

      <Heading size="small">Why this score</Heading>
      <Table>
        {readiness.factors.map((factor) => (
          <Row key={factor.key}>
            <Cell>
              <Text>{factor.met ? '✓' : '○'} {factor.label}</Text>
            </Cell>
            <Cell>
              <Text>{factor.points}/{factor.maxPoints}</Text>
            </Cell>
            <Cell>
              <Text>{factor.detail}</Text>
            </Cell>
          </Row>
        ))}
      </Table>

      {readiness.suggestions.length > 0 && (
        <Fragment>
          <Heading size="small">To reach Ready</Heading>
          {readiness.suggestions.map((suggestion, i) => (
            <Text key={i}>• {suggestion}</Text>
          ))}
        </Fragment>
      )}

      <Heading size="small">Possible duplicates</Heading>
      {duplicates.length === 0 ? (
        <Text>No likely duplicates in this project. 🎉</Text>
      ) : (
        duplicates.map((dup) => (
          <Text key={dup.key}>
            <Link href={dup.browseUrl}>{dup.key}</Link>
            {' — '}{dup.summary} <Em>({dup.reason}, {Math.round(dup.score * 100)}% match)</Em>
          </Text>
        ))
      )}

      <Heading size="small">Assignee workload (Teamwork Graph)</Heading>
      {workload.available ? (
        <Fragment>
          <Text>
            <Strong>{data.assignee || 'Unassigned'}</Strong> has {workload.openCount} open assigned work item(s)
            {workload.hasMore ? ' (more than 25)' : ''}.
            {workload.openCount >= 8 ? ' Heavily loaded — consider reassigning before sprint planning.' : ''}
          </Text>
          {workload.items.slice(0, 5).map((item) => (
            <Text key={item.key}>• {item.key} — {item.title} ({item.status})</Text>
          ))}
        </Fragment>
      ) : (
        <Text>
          <Em>Teamwork Graph unavailable: {workload.reason} Showing Jira data only.</Em>
        </Text>
      )}

      <ButtonSet>
        <Button
          text={actionState === 'done' ? '✓ Marked triage-ready' : 'Mark triage-ready'}
          onClick={markReady}
          isDisabled={actionState === 'busy'}
        />
        <Button text="Refresh" onClick={load} isDisabled={loading} />
      </ButtonSet>
      {actionState === 'failed' && (
        <SectionMessage title="Could not mark triage-ready" appearance="error">
          <Text>The label/comment update failed. Check that you have permission to edit this issue.</Text>
        </SectionMessage>
      )}
    </Fragment>
  );
};

export const run = render(
  <IssuePanel>
    <App />
  </IssuePanel>
);
