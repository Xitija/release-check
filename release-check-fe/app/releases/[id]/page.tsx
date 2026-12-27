import { Suspense } from "react";
import { ReleaseEditor } from "../../components";

export default function Page({ params }: PageProps<"/releases/[id]">) {
  return <Suspense fallback={<main className="panel not-found">Loading release…</main>}><ReleaseEditorRoute params={params} /></Suspense>;
}

async function ReleaseEditorRoute({ params }: { params: PageProps<"/releases/[id]">["params"] }) {
  const { id } = await params;
  return <ReleaseEditor releaseId={id} />;
}
