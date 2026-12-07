/** Scelte rapide per età e genere, uguali in tutte le schermate. */
export type AgePreset = { label: string; min?: number; max?: number }

export const AGE_PRESETS: AgePreset[] = [
  { label: '0–3', min: 0, max: 3 },
  { label: '4–6', min: 4, max: 6 },
  { label: '7–9', min: 7, max: 9 },
  { label: '10–14', min: 10, max: 14 },
  { label: '15+', min: 15 },
  { label: 'Adulti', min: 18 },
]

export const BASE_GENRES = ['Narrativa', 'Ragazzi', 'Albi illustrati', 'Fantasy', 'Gialli', 'Classici', 'Poesia', 'Saggistica', 'Storia', 'Scienza', 'Fumetti', 'Cucina', 'Viaggi', 'Arte']

export const ageText = (label: string) => (label === 'Adulti' ? label : `${label} anni`)
