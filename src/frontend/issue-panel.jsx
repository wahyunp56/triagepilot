// TriagePilot — Jira issue panel (UI Kit 2, @forge/react).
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

import React, { useState, useEffect, useCallback } from 'react';
import ForgeReconciler, {
  useProductContext,
  Text,
  Heading,
  SectionMessage,
  DynamicTable,
  Button,
  ButtonGroup,
  Lozenge,
  Link,
  Strong,
  Em,
  Stack,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const BAND_APPEARANCE = {
  Ready: 'success',
  'Needs work': 'inprogress',
  'Not ready': 'removed',
};

const App = () => {
  const context = useProductContext();
  const issueKey =
    context?.extension?.issue?.key || context?.extension?.issueKey || null;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionState, setActionState] = useState('idle'); // idle | busy | done | failed

  const load = useCallback(async () => {
    if (!issueKey) return;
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
  }, [issueKey]);

  useEffect(() => {
    load();
  }, [load]);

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

  if (!issueKey || (loading && !data)) {
    return <Text>Loading TriagePilot…</Text>;
  }

  if (error && !data) {
    return (
      <Stack space="space.100">
        <SectionMessage title="TriagePilot couldn't load" appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
        <Button onClick={load}>Retry</Button>
      </Stack>
    );
  }

  const { readiness, staleness, duplicates, workload } = data;

  return (
    <Stack space="space.150">
      <Heading size="medium">
        TriagePilot — {readiness.score}/100 · {readiness.band}
      </Heading>
      <Lozenge appearance={BAND_APPEARANCE[readiness.band] || 'default'}>
        {readiness.band}
      </Lozenge>
      <Text>
        {readiness.band === 'Ready'
          ? 'This issue is ready for sprint planning — a developer can pick it up as-is.'
          : readiness.band === 'Needs work'
            ? 'Almost there. Fix the gaps below and this issue is sprint-ready.'
            : 'Not ready for sprint planning yet — the gaps below block a clean handoff.'}
      </Text>

      {staleness.stale && (
        <SectionMessage
          title={`Stale issue — untouched for ${staleness.daysSinceUpdate} days`}
          appearance="warning"
        >
          <Text>{staleness.reason}</Text>
        </SectionMessage>
      )}

      <Heading size="small">Why this score</Heading>
      <DynamicTable
        head={{
          cells: [
            { key: 'factor', content: 'Factor' },
            { key: 'points', content: 'Points' },
            { key: 'detail', content: 'Detail' },
          ],
        }}
        rows={readiness.factors.map((factor) => ({
          key: factor.key,
          cells: [
            {
              key: 'factor',
              content: (
                <Text>
                  {factor.met ? '✓' : '○'} {factor.label}
                </Text>
              ),
            },
            {
              key: 'points',
              content: (
                <Text>
                  {factor.points}/{factor.maxPoints}
                </Text>
              ),
            },
            { key: 'detail', content: <Text>{factor.detail}</Text> },
          ],
        }))}
      />

      {readiness.suggestions.length > 0 && (
        <Stack space="space.050">
          <Heading size="small">To reach Ready</Heading>
          {readiness.suggestions.map((suggestion, i) => (
            <Text key={i}>• {suggestion}</Text>
          ))}
        </Stack>
      )}

      <Heading size="small">Possible duplicates</Heading>
      {duplicates.length === 0 ? (
        <Text>No likely duplicates in this project. 🎉</Text>
      ) : (
        duplicates.map((dup) => (
          <Text key={dup.key}>
            <Link href={dup.browseUrl}>{dup.key}</Link>
            {' — '}
            {dup.summary}{' '}
            <Em>
              ({dup.reason}, {Math.round(dup.score * 100)}% match)
            </Em>
          </Text>
        ))
      )}

      <Heading size="small">Assignee workload (Teamwork Graph)</Heading>
      {workload.available ? (
        <Stack space="space.050">
          <Text>
            <Strong>{data.assignee || 'Unassigned'}</Strong> has {workload.openCount} open
            assigned work item(s)
            {workload.hasMore ? ' (more than 25)' : ''}.
            {workload.openCount >= 8
              ? ' Heavily loaded — consider reassigning before sprint planning.'
              : ''}
          </Text>
          {workload.items.slice(0, 5).map((item) => (
            <Text key={item.key}>
              • {item.key} — {item.title} ({item.status})
            </Text>
          ))}
        </Stack>
      ) : (
        <Text>
          <Em>Teamwork Graph unavailable: {workload.reason} Showing Jira data only.</Em>
        </Text>
      )}

      <ButtonGroup>
        <Button onClick={markReady} isDisabled={actionState === 'busy'}>
          {actionState === 'done' ? '✓ Marked triage-ready' : 'Mark triage-ready'}
        </Button>
        <Button onClick={load} isDisabled={loading}>
          Refresh
        </Button>
      </ButtonGroup>
      {actionState === 'failed' && (
        <SectionMessage title="Could not mark triage-ready" appearance="error">
          <Text>
            The label/comment update failed. Check that you have permission to edit this issue.
          </Text>
        </SectionMessage>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
