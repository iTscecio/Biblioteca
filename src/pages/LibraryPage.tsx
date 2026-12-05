import { ButtonLink, EmptyState, PageHeader } from '../components/ui'

export function LibraryPage() {
  return (
    <>
      <PageHeader title="Libreria" subtitle="0 libri" />
      <EmptyState
        title="Gli scaffali sono vuoti"
        text="Qui vedrai i tuoi libri a scaffali, a griglia di copertine o in elenco, dentro i tuoi mobili veri."
      >
        <ButtonLink to="/aggiungi" icon="plus">
          Aggiungi libri
        </ButtonLink>
      </EmptyState>
    </>
  )
}
