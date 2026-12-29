// Вкладка «Новости» в студии: запуск выпуска и журнал запусков.
import { useCallback, useEffect, useState } from 'react'
import { Loader2, Newspaper } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { Run } from '../shared/news.ts'
import { api, errorText } from './studioApi.ts'

export default function NewsAdmin({ password, active }: { password: string; active: boolean }) {
  const [runs, setRuns] = useState<Run[] | null>(null)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const running = runs?.[0]?.status === 'running'

  const refresh = useCallback(() => {
    api<{ runs: Run[] }>(password, 'news').then(
      (reply) => setRuns(reply.runs),
      (cause) => setError(errorText(cause)),
    )
  }, [password])

  // Пока выпуск готовится, журнал перечитывается. Сам конвейер от страницы не зависит.
  useEffect(() => {
    if (!active) return
    refresh()
    if (!running) return
    const timer = setInterval(refresh, 10_000)
    return () => clearInterval(timer)
  }, [active, running, refresh])

  async function start() {
    setStarting(true)
    setError('')
    try {
      await api(password, 'news', { method: 'POST' })
      refresh()
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4 pt-3">
      <p className="text-muted-foreground">Выпуск выходит сам каждый день в 09:00 по Астане. Страницу можно закрыть: всё идёт на сервере.</p>
      <div className="flex flex-wrap gap-2">
        <Button className="h-11" disabled={starting || running} onClick={start}>
          {starting || running ? <Loader2 className="animate-spin" /> : <Newspaper />}
          {running ? 'Выпуск готовится…' : 'Запустить выпуск'}
        </Button>
        <Button variant="outline" className="h-11" nativeButton={false} render={<a href="/news" target="_blank" />}>
          Открыть новости
        </Button>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {runs && !runs.length && <p className="text-muted-foreground">Запусков ещё не было.</p>}
      {runs?.map((run) => (
        <Card key={run.id}>
          <CardHeader>
            <CardTitle>
              {new Date(run.startedAt).toLocaleString('ru-RU')} · {run.trigger === 'button' ? 'по кнопке' : 'по расписанию'}
            </CardTitle>
            <CardDescription role="status">
              {run.stage}
              {run.error && `: ${run.error}`}
            </CardDescription>
          </CardHeader>
          {run.sources.length > 0 && (
            <CardContent className="flex flex-col gap-2">
              <p>
                Свежих новостей: {run.sources.reduce((sum, source) => sum + source.fresh, 0)}, кандидатов по теме: {run.candidates.length}
              </p>
              <ul className="flex flex-col gap-1">
                {run.stories.map((story) => (
                  <li key={story.n}>
                    {story.id ? (
                      <a href={`/news/${story.id}`} target="_blank" className="underline underline-offset-4">
                        {run.candidates[story.n - 1]?.title}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">
                        {run.candidates[story.n - 1]?.title} — не вышла: {story.failed}
                      </span>
                    )}{' '}
                    · голосов {run.ranking.find((row) => row.n === story.n)?.votes} из {run.votes.length}
                  </li>
                ))}
              </ul>
            </CardContent>
          )}
        </Card>
      ))}
    </div>
  )
}
