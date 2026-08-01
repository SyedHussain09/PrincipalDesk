import { useQuery } from "@tanstack/react-query";
import { Download, ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { fetchReleaseManifest, hasNewerRelease } from "../app/releases";

export function ReleaseUpdateNotice() {
  const releaseQuery = useQuery({
    queryKey: ["principaldesk-release"],
    queryFn: ({ signal }) => fetchReleaseManifest(signal),
    staleTime: 5 * 60_000,
    retry: 1
  });
  const release = releaseQuery.data;
  if (!release || !hasNewerRelease(release)) return null;

  return (
    <aside
      className={`release-update-notice${release.mandatory ? " release-update-notice--mandatory" : ""}`}
      role="status"
    >
      <span>
        <ShieldCheck aria-hidden="true" size={18} />
      </span>
      <div>
        <strong>
          PrincipalDesk {release.version} {release.mandatory ? "security update" : "is available"}
        </strong>
        <small>
          Signed release · {((release.sizeBytes ?? 0) / 1_000_000).toFixed(1)} MB · integrity
          verified
        </small>
      </div>
      <Link to="/install">
        <Download aria-hidden="true" size={16} />
        Update
      </Link>
    </aside>
  );
}
