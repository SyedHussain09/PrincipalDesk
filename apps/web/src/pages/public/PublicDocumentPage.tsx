import { Link } from "react-router";
import { productConfig } from "@nizamhq/config";

const content = {
  security: {
    title: "Security at NizamHQ",
    intro:
      "Security is designed around tenant isolation, minimum access, private records and visible authorization.",
    sections: [
      [
        "Tenant isolation",
        "Business records are tenant-scoped and protected by PostgreSQL Row-Level Security."
      ],
      [
        "Sensitive access",
        "Capabilities, branch scope and explicit support sessions govern privileged access."
      ],
      [
        "No surveillance",
        "Location is optional and collected only during an enabled attendance action. Biometric templates are never stored."
      ],
      [
        "Responsible disclosure",
        "A production security contact will be published before commercial launch."
      ]
    ]
  },
  privacy: {
    title: "Privacy notice",
    intro:
      "NizamHQ is designed to collect only the staff information needed for authorized operations.",
    sections: [
      [
        "Purpose",
        "Institutions control attendance, leave, contract and payroll records for their authorized users."
      ],
      [
        "Data minimization",
        "Optional location is event-bound. Permanent public document links are not used."
      ],
      [
        "Control",
        "Tenant exports, retention settings, archival and controlled deletion processes are provided."
      ],
      [
        "Status",
        "This product does not claim regulatory certification that has not been independently obtained."
      ]
    ]
  },
  terms: {
    title: "Product terms",
    intro: "These draft product terms describe operating boundaries for a guided pilot.",
    sections: [
      [
        "Authorized use",
        "Customers are responsible for assigning appropriate roles and maintaining accurate policies."
      ],
      [
        "Human approval",
        "Automated attendance impacts remain proposed until authorized under tenant policy."
      ],
      ["Payment records", "Recording payment does not itself transfer funds."],
      [
        "Pilot status",
        "Commercial terms and service commitments must be executed separately before production use."
      ]
    ]
  }
} as const;

export function PublicDocumentPage({ kind }: { kind: keyof typeof content }) {
  const document = content[kind];
  return (
    <main className="document-page">
      <Link className="public-brand" to="/">
        <span className="brand-mark">N</span>
        <strong>{productConfig.name}</strong>
      </Link>
      <article>
        <span className="eyebrow">Trust center</span>
        <h1>{document.title}</h1>
        <p className="document-lead">{document.intro}</p>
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
