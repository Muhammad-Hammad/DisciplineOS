import type { ImportDryRunResultDTO } from '@shared/schemas/import.schema'

import type { ReactElement } from 'react'

import { Suspense, lazy, useState } from 'react'

import { Link } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'

const LazyEditor = lazy(async () => import('@monaco-editor/react'))

type TabKey = 'form' | 'json' | 'markdown'

function dayHeading(ms: number): string {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${String(y)}-${m}-${day}`
}

export default function AddTaskPage(): ReactElement {

  const [tab, setTab] = useState<TabKey>('form')




  const [jsonDraft, setJsonDraft] = useState<string>(




    '{"version":1,"tasks":[{"title":"Example","startsAt":0,"durationMin":25}]}',




  )




  const [mdDraft, setMdDraft] = useState<string>(() => {


    const d = dayHeading(Date.now())


    return ['## ' + d, '- [ ] 09:05 Example task under dated section (25min) #labs !3'].join('\n')


  })




  const [jsonDry, setJsonDry] = useState<ImportDryRunResultDTO | null>(null)


  const [mdDry, setMdDry] = useState<ImportDryRunResultDTO | null>(null)










  const activeDry = tab === 'json' ? jsonDry : tab === 'markdown' ? mdDry : null


  const dryOkJson = jsonDry?.ok ?? false


  const dryOkMd = mdDry?.ok ?? false






  return (






    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-4 p-6 text-zinc-50">















      <header className="flex items-center justify-between">









        <h1 className="text-xl font-semibold text-indigo-200">Add tasks</h1>



        <Button asChild variant="outline" className="min-h-11 min-w-11">




          <Link to="/">Back</Link>




        </Button>






      </header>



















      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>




        <TabsList className="w-full justify-between">




          <TabsTrigger className="min-h-11 min-w-11" value="form">




            Form




          </TabsTrigger>




          <TabsTrigger className="min-h-11 min-w-11" value="json">




            JSON




          </TabsTrigger>




          <TabsTrigger className="min-h-11 min-w-11" value="markdown">




            Markdown




          </TabsTrigger>




        </TabsList>

















        <TabsContent value="form" className="space-y-2">




          <p className="text-sm text-zinc-400">






            Open Dashboard quick-add for the full Zod-backed form.




          </p>




        </TabsContent>

















        <TabsContent value="json" className="space-y-3">






          <DryRunHint dry={jsonDry} kind="JSON" />



          <div className="flex flex-wrap gap-2">




            <Button


              className="min-h-11 min-w-11"


              type="button"


              onClick={() =>


                void window.api.importer.pickJsonThenPreview().then(setJsonDry).catch(console.error)




              }






            >






              Pick JSON






            </Button>








            <Button


              className="min-h-11 min-w-11"


              type="button"


              variant="outline"


              onClick={() => void window.api.importer.previewJsonText({ text: jsonDraft }).then(setJsonDry)}


            >









              Preview envelope






            </Button>








            <Button


              className="min-h-11 min-w-11"


              type="button"


              variant="outline"


              onClick={() => {


                void (async (): Promise<void> => {


                  try {


                    const picked = await window.api.system.showOpenDialog({


                      filters: [{ name: 'JSON', extensions: ['json'] }],


                    })


                    if (picked === null) return


                    await window.api.importer.commitJson({ filePath: picked })


                  } catch (reason) {


                    console.error(reason)


                  }


                })()


              }}


            >









              Commit picked file




            </Button>

















            <Button


              className="min-h-11 min-w-11"


              disabled={!dryOkJson}


              type="button"


              onClick={() => {


                void window.api.importer.commitJsonFromText({ text: jsonDraft }).catch(console.error)




              }}


            >






              Commit editor buffer




            </Button>

















          </div>

















          <div className="h-72 overflow-hidden rounded-md border border-zinc-800">




            <Suspense fallback={<div className="p-4 text-xs text-zinc-500">Loading editor</div>}>



              <LazyEditor language="json" theme="vs-dark" value={jsonDraft} onChange={(v) => setJsonDraft(v ?? '')} />


            </Suspense>



          </div>




        </TabsContent>

















        <TabsContent value="markdown" className="space-y-3">






          <DryRunHint dry={mdDry} kind="Markdown" />



          <p className="rounded-md border border-zinc-800 bg-zinc-950/70 p-3 text-[11px] text-zinc-400">



            Put tasks under{' '}




            <code className="text-indigo-200">## YYYY-MM-DD</code>; lines look like{' '}




            <code className="font-mono text-zinc-100">





              - [ ] HH:MM Title (NNmin, work/short×long) #cat !pri






            </code>




          </p>

















          <Textarea


            spellCheck={false}


            rows={14}


            className="font-mono"


            value={mdDraft}


            onChange={(e) => setMdDraft(e.target.value)}


          />

















          <div className="flex flex-wrap gap-2">




            <Button


              className="min-h-11 min-w-11"


              type="button"


              onClick={() => void window.api.importer.previewMarkdown({ text: mdDraft }).then(setMdDry)}


            >






              Preview Markdown




            </Button>








            <Button


              className="min-h-11 min-w-11"


              disabled={!dryOkMd}


              type="button"


              variant="outline"


              onClick={() => void window.api.importer.commitMarkdown({ text: mdDraft }).catch(console.error)}


            >






              Commit Markdown




            </Button>




          </div>




        </TabsContent>



      </Tabs>








      <DryRunPanel dry={activeDry} />








    </div>

















  )


}

















function DryRunHint(props: { dry: ImportDryRunResultDTO | null; kind: string }): ReactElement {




  if (props.dry === null) {


    return <p className="text-xs text-zinc-500">Dry-run pending for {props.kind} tab.</p>




  }






  const count = props.dry.parsed.length


  const text = props.dry.ok




    ? `Ready to commit ${props.kind.toLowerCase()} (${String(count)} parsed row(s)).`


    : `${props.kind} blocked: ${props.dry.errors.length.toString()} diagnostics.`











  return <p className={`text-xs ${props.dry.ok ? 'text-emerald-300' : 'text-amber-300'}`}>{text}</p>




}

















function DryRunPanel(props: { dry: ImportDryRunResultDTO | null }): ReactElement {




  const data = props.dry















  if (data === null) {




    return <p className="text-xs text-zinc-500">No importer preview rendered for this tab.</p>


  }

















  return (






    <section className="space-y-3 rounded-md border border-zinc-800 bg-zinc-900/35 p-3 text-sm">






      <div className="flex flex-wrap items-center justify-between gap-2">




        <div className="font-semibold text-zinc-200">{data.path}</div>










        <span className={`text-[11px] ${data.ok ? 'text-emerald-300' : 'text-amber-300'}`}>


          {data.ok ? 'ok' : 'blocked'}



        </span>




      </div>

















      {data.parsed.length === 0 ? (






        ''


      ) : (






        <div>



          <div className="text-[11px] uppercase tracking-wide text-zinc-500">parsed tasks</div>


          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-zinc-200">





            {data.parsed.map((t, idx) => (






              <li key={`${t.title}-${String(idx)}`}>{t.title}: {new Date(t.startsAt).toLocaleString()}</li>

















            ))}




          </ul>




        </div>

















      )}




      {data.errors.length === 0 ? (















        ''








      ) : (















        <table className="w-full border-collapse text-left text-[11px] text-zinc-100">















          <thead className="bg-zinc-950">









            <tr>




              <th className="border border-zinc-800 px-2 py-1">Line</th>

















              <th className="border border-zinc-800 px-2 py-1">Path</th>



              <th className="border border-zinc-800 px-2 py-1">Message</th>



              <th className="border border-zinc-800 px-2 py-1">Hint</th>




            </tr>




          </thead>

















          <tbody>




            {data.errors.map((row, idx) => (















              <tr key={`${String(idx)}-${row.path}-${row.message}`}>

















                <td className="border border-zinc-800 px-2 py-1">{row.line ?? '—'}</td>

















                <td className="border border-zinc-800 px-2 py-1 font-mono">{row.path}</td>

















                <td className="border border-zinc-800 px-2 py-1">{row.message}</td>

















                <td className="border border-zinc-800 px-2 py-1 text-zinc-400">{row.fixHint}</td>



              </tr>




            ))}

















          </tbody>




        </table>

















      )}




    </section>




  )


}
