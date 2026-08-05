import { Link } from "react-router";
import { productConfig } from "@nizamhq/config";
import { BrandMark } from "../../components/BrandMark";

const content = {
  security: {
    title: "Security at PrincipalDesk",
    intro:
      "PrincipalDesk protects institutional records through tenant isolation, minimum access, private storage, and traceable authorization.",
    sections: [
      [
        "Tenant isolation",
        "Every operational record is tenant-scoped and protected by PostgreSQL Row-Level Security. Access is checked again at sensitive server functions."
      ],
      [
        "Identity and privileged access",
        "Accounts are invitation-only. Strong passwords, verified email recovery, roles, campus scope, tenant isolation, and time-limited support sessions govern privileged access."
      ],
      [
        "Auditability and data minimization",
        "Sensitive actions are recorded for review. Optional location is event-bound, and PrincipalDesk does not store biometric templates."
      ],
      [
        "Responsible disclosure",
        "Report a suspected vulnerability or security incident privately to xbotstartup@gmail.com. Do not include passwords, OTPs, or staff records in the first message."
      ]
    ]
  },
  privacy: {
    title: "Privacy notice",
    intro:
      "This notice explains how PrincipalDesk handles the information an institution submits to operate its staff workspace.",
    sections: [
      [
        "Who controls staff information",
        "The subscribing institution decides why staff information is used and who may access it. PrincipalDesk processes that information to provide the service and support the institution."
      ],
      [
        "Information and purpose",
        "The service may process identity, contact, role, campus, attendance, leave, contract, payroll preparation, subscription, and audit information. It is used only for authorized operations, security, support, and service administration."
      ],
      [
        "Storage, sharing, and protection",
        "Production hosting uses Netlify and Supabase. Records are not sold. Access is role-based, tenant-scoped, and logged; service providers receive only the access needed to operate the platform."
      ],
      [
        "Retention, export, and deletion",
        "Institutions can request an export, controlled account closure, or deletion subject to contractual, security, and record-retention requirements. Staff privacy requests should normally be directed to their institution."
      ],
      [
        "Contact and status",
        "Privacy questions may be sent to xbotstartup@gmail.com or PrincipalDesk, Gujranwala, Pakistan. PrincipalDesk does not claim a regulatory certification that has not been independently obtained."
      ]
    ]
  },
  terms: {
    title: "Service terms",
    intro:
      "These terms set the operating boundaries for an institution using PrincipalDesk. The institution-specific quotation or order agreed through PrincipalDesk support forms part of these terms.",
    sections: [
      [
        "Subscription and payment",
        "PrincipalDesk is offered on a monthly or yearly subscription agreed privately. Payments are collected manually and recorded in the platform; recording a payment does not itself transfer funds. Access may be restricted when a subscription expires or remains unpaid."
      ],
      [
        "Authorized and lawful use",
        "Customers must provide accurate information, assign appropriate roles, protect account credentials, and use the service lawfully. The institution is responsible for its staff notices, policies, payroll decisions, and legal basis for processing employee information."
      ],
      [
        "Human approval",
        "Attendance exceptions and payroll impacts remain proposals until an authorized person approves them under the institution's policy. PrincipalDesk is an operational tool, not legal, tax, or accounting advice."
      ],
      [
        "Availability, support, and acceptable use",
        "PrincipalDesk provides support through its published contact channels and works to restore service promptly. Customers must not probe, disrupt, reverse engineer, misuse, or attempt to access another institution's data."
      ],
      [
        "Exit and changes",
        "An institution may request an export before closure. PrincipalDesk may update the service or these terms for security, legal, or operational reasons and will communicate material changes through the application or registered contact."
      ],
      [
        "Contact",
        "Commercial or service questions may be sent to xbotstartup@gmail.com or PrincipalDesk, Gujranwala, Pakistan."
      ]
    ]
  }
} as const;

export function PublicDocumentPage({ kind }: { kind: keyof typeof content }) {
  const document = content[kind];
  return (
    <main className="document-page">
      <Link className="public-brand" to="/">
        <BrandMark />
        <strong>{productConfig.name}</strong>
      </Link>
      <article>
        <span className="eyebrow">Trust center</span>
        <h1>{document.title}</h1>
        <p className="document-lead">{document.intro}</p>
        <p className="document-updated">Last updated 30 July 2026</p>
        {document.sections.map(([title, body]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{body}</p>
          </section>
        ))}
      </article>
    </main>
  );
}
