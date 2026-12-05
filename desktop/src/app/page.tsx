import { connection } from "next/server";
import { Suspense } from "react";
import { App } from "@/components/App";
import { getWorkbook } from "@/lib/workbook";

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-stone-500">Loading your training sheet…</p>}>
      <Loader searchParams={searchParams} />
    </Suspense>
  );
}

async function Loader({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const { tab, build } = await searchParams;
  let workbook;
  try {
    workbook = await getWorkbook();
  } catch (e) {
    return (
      <div className="mx-auto max-w-xl p-8">
        <h1 className="text-lg font-semibold">Couldn&apos;t load the sheet</h1>
        <p className="mt-2 whitespace-pre-wrap text-sm text-stone-600">{e instanceof Error ? e.message : String(e)}</p>
        <p className="mt-4 text-sm text-stone-500">See README.md for setup.</p>
      </div>
    );
  }
  return <App initial={workbook} initialTab={String(tab ?? "")} initialBuild={String(build ?? "")} />;
}
