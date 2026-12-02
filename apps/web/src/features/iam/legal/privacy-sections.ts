import type { LegalSection } from './LegalDocument';

const S = 'legal.privacy.sections';

/**
 * Privacy Policy of the academic MVP (SCRUM-47, completed in SCRUM-49). When this text changes,
 * TERMS_VERSION on the API must change with it (TS-IAM-001): the pages show the version the
 * API returns, so the web keeps no copy of it.
 */
export const PRIVACY_SECTIONS: LegalSection[] = [
  // SCRUM-49 (controller and contact).
  { title: `${S}.controller.title`, blocks: [{ paragraph: `${S}.controller.p1` }] },
  // TS-IAM-001 (data model, confirmPassword never stored); Domain Model (User, UserProfile);
  // ADR-002 (Argon2id); ADR-011 (hasSeenWelcome).
  {
    title: `${S}.data.title`,
    blocks: [
      { paragraph: `${S}.data.p1` },
      {
        list: [
          `${S}.data.names`,
          `${S}.data.email`,
          `${S}.data.password`,
          `${S}.data.acceptance`,
          `${S}.data.welcome`,
          `${S}.data.timestamps`,
        ],
      },
    ],
  },
  // Domain Model — UserSession; ADR-002 (refresh token hashed, access token in memory, sliding
  // expiry); SCRUM-54 (absolute limit).
  {
    title: `${S}.session.title`,
    blocks: [{ paragraph: `${S}.session.p1` }, { paragraph: `${S}.session.p2` }],
  },
  // ADR-002 and TS-IAM-001 (HttpOnly refresh cookie); ADR-011 (localStorage welcome key).
  {
    title: `${S}.browser.title`,
    blocks: [
      { paragraph: `${S}.browser.p1` },
      { list: [`${S}.browser.cookie`, `${S}.browser.welcome`] },
    ],
  },
  // TS-IAM-001 (purpose of registration); adoption requests and Diango (SCRUM-49).
  {
    title: `${S}.purpose.title`,
    blocks: [
      {
        list: [
          `${S}.purpose.account`,
          `${S}.purpose.session`,
          `${S}.purpose.acceptance`,
          `${S}.purpose.adoption`,
          `${S}.purpose.diango`,
        ],
      },
    ],
  },
  // SCRUM-49: performance of a contract (GDPR art. 6.1.b), not consent.
  { title: `${S}.basis.title`, blocks: [{ paragraph: `${S}.basis.p1` }] },
  // NFR — Privacy, Data minimization.
  { title: `${S}.minimization.title`, blocks: [{ paragraph: `${S}.minimization.p1` }] },
  // SCRUM-49 (while the account is active, deleted on request); ADR-002 and SCRUM-54 (session).
  {
    title: `${S}.retention.title`,
    blocks: [{ paragraph: `${S}.retention.p1` }, { paragraph: `${S}.retention.p2` }],
  },
  // SCRUM-57 (Vercel, Railway); ADR-014 (Resend); Diango (Anthropic).
  {
    title: `${S}.recipients.title`,
    blocks: [
      { paragraph: `${S}.recipients.p1` },
      {
        list: [
          `${S}.recipients.vercel`,
          `${S}.recipients.railway`,
          `${S}.recipients.resend`,
          `${S}.recipients.anthropic`,
        ],
      },
    ],
  },
  // NFR — Privacy; SCRUM-49 (rights exercised by email, no automatic delete button).
  {
    title: `${S}.rights.title`,
    blocks: [{ paragraph: `${S}.rights.p1` }, { paragraph: `${S}.rights.p2` }],
  },
  // ADR-002; NFR — Security.
  {
    title: `${S}.security.title`,
    blocks: [{ list: [`${S}.security.hash`, `${S}.security.logs`, `${S}.security.cookie`] }],
  },
  // TS-IAM-001 (termsVersion); SCRUM-47.
  { title: `${S}.changes.title`, blocks: [{ paragraph: `${S}.changes.p1` }] },
];
