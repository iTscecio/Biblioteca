import { ButtonLink, EmptyState, PageHeader } from '../components/ui'

export function SearchPage() {
  return (
    <>
      <PageHeader title="Cerca" />
      <EmptyState
        title="Ritrova ogni libro in un attimo"
        text="Cercherai per titolo, autore, editore o ISBN e potrai combinare filtri per genere, età e posizione. Prima servono dei libri da cercare."
      >
        <ButtonLink to="/aggiungi" icon="plus" variant="secondary">
          Aggiungi libri
        </ButtonLink>
      </EmptyState>
    </>
  )
}
