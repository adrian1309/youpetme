import type { LegalSection } from './LegalDocument';

const S = 'legal.terms.sections';

/**
 * Terms of Service of the academic MVP (SCRUM-47, completed in SCRUM-49). When this text
 * changes, TERMS_VERSION on the API must change with it (TS-IAM-001): the pages show the
 * version the API returns, so the web keeps no copy of it.
 */
export const TERMS_SECTIONS: LegalSection[] = [
  // Project Overview; AGENTS.md (Purpose: TFM).
  {
    title: `${S}.service.title`,
    blocks: [{ paragraph: `${S}.service.p1` }, { paragraph: `${S}.service.p2` }],
  },
  // Non Functional Requirements — Availability (academic prototype, no SLA).
  { title: `${S}.status.title`, blocks: [{ paragraph: `${S}.status.p1` }] },
  // TS-IAM-001 (input rules, unique email); ADR-002 (password policy); Domain Model — MVP roles.
  {
    title: `${S}.account.title`,
    blocks: [{ paragraph: `${S}.account.p1` }, { paragraph: `${S}.account.p2` }],
  },
  // TS-IAM-001 (authenticated after registering); ADR-002 (sliding refresh cookie); SCRUM-54
  // (absolute session limit). No figures: the real durations live in the API configuration.
  { title: `${S}.session.title`, blocks: [{ paragraph: `${S}.session.p1` }] },
  // TS-IAM-001 (termsAcceptedAt, termsVersion); NFR — Lawful basis; SCRUM-47.
  {
    title: `${S}.acceptance.title`,
    blocks: [{ paragraph: `${S}.acceptance.p1` }, { paragraph: `${S}.acceptance.p2` }],
  },
  // SCRUM-49 (owner, contact, deletion by email, governing law).
  {
    title: `${S}.contact.title`,
    blocks: [{ list: [`${S}.contact.owner`, `${S}.contact.closing`, `${S}.contact.law`] }],
  },
];
