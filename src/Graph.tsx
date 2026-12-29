// Граф турнира: общий узел сверху, две ветки с дописанными строками на стрелках, голоса внизу.
import type { ReactNode } from 'react'
import { ArrowDown } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { versionUrl } from '../shared/studio.ts'

export type GraphImage = { id: string; label: string; alt: string; winner: boolean; votes: number; /** Что дописано на стрелке к этой картинке. */ edge?: string; problem?: string; prompt: string }
export type GraphBranch = { title: string; images: GraphImage[] }

export function Arrow({ children }: { children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 py-1 text-muted-foreground">
      <div className="h-3 w-px bg-border" />
      {children && <div className="max-w-full rounded-md border border-dashed bg-muted/40 px-2 py-1 text-center text-xs break-words text-foreground">{children}</div>}
      <ArrowDown className="size-4" aria-hidden />
    </div>
  )
}

export function Node({ title, children, className = '' }: { title: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={`w-full rounded-xl border bg-card p-3 text-sm text-card-foreground ${className}`}>
      <p className="font-semibold">{title}</p>
      {children}
    </div>
  )
}

export default function TournamentGraph({ start, branches, result }: { start: ReactNode; branches: GraphBranch[]; result?: ReactNode }) {
  return (
    <div className="flex flex-col items-center">
      <div className="w-full max-w-xs">{start}</div>
      <div className="h-4 w-px bg-border" />
      {/* Развилка: горизонтальная линия между серединами двух колонок. */}
      <div className="h-px w-1/2 bg-border" />
      <div className="grid w-full grid-cols-2 items-start gap-2 sm:gap-5">
        {branches.map((branch) => (
          <section key={branch.title} aria-label={branch.title} className="flex min-w-0 flex-col items-center">
            <Arrow>{branch.title}</Arrow>
            {branch.images.map((image, i) => (
              <div key={image.id} className="flex w-full flex-col items-center">
                {i > 0 && <Arrow>{image.edge}</Arrow>}
                <div className={`w-full overflow-hidden rounded-xl border bg-card text-sm ${image.winner ? 'ring-3 ring-primary' : ''}`}>
                  <a href={versionUrl(image.id)} target="_blank" rel="noreferrer">
                    <img src={versionUrl(image.id)} alt={image.alt} loading="lazy" className="aspect-square w-full object-cover" />
                  </a>
                  <div className="flex flex-col gap-1.5 p-2 sm:p-3">
                    <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                      {image.label}
                      {image.winner && <Badge>Победитель</Badge>}
                      {image.votes > 0 && <Badge variant="secondary">Голосов: {image.votes}</Badge>}
                    </p>
                    {image.problem && <p className="text-xs text-muted-foreground">Что было не так: {image.problem}</p>}
                    <details className="text-xs">
                      <summary className="cursor-pointer text-muted-foreground">Весь промпт</summary>
                      <p className="mt-1 break-words whitespace-pre-line">{image.prompt}</p>
                    </details>
                  </div>
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>
      {result && (
        <>
          <Arrow />
          <div className="w-full">{result}</div>
        </>
      )}
    </div>
  )
}
