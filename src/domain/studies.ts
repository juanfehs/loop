/**
 * Los estudios detrás del impacto por músculo. Solo los que se leyeron (el resumen, no siempre el texto
 * completo). Casi todos miden con electrodos cuánto se activa un músculo, que no es cuánto crece.
 */
export interface Study {
  /** Primer autor, o la revista si no se pudo confirmar. */
  who: string;
  year: number;
  url: string;
}

const paper = (who: string, year: number, id: string): Study => ({
  who: `${who} et al.`,
  year,
  url: `https://consensus.app/papers/details/w:${id}/`,
});

// prettier-ignore
export const STUDIES = {
  // Deportes
  zhang: paper('Zhang', 2026, '89067bed-316d-4c33-8d4b-cbe640198b20'),
  jiang: paper('Jiang', 2025, 'b60f1313-2a4d-4be8-9185-80af39cebd3e'),
  golas: paper('Gołaś', 2026, 'e47d9d1c-3e5e-4501-9934-4e078940678e'),
  lin: paper('Lin', 2023, 'ac8e89ea-f1bd-44ed-a8c6-bcf93561886a'),
  gomes: paper('Gomes', 2013, '3614dba4-f9af-48e3-8360-a1714a4c8dd9'),
  lemansec: paper('Le Mansec', 2017, '803eaf42-28b2-4471-a618-424792fc827b'),
  wu: paper('Wu', 2025, '78b1c491-8d51-46f0-af33-7901d3388cfa'),
  chang: paper('Chang', 2021, '01a458aa-bffa-40d0-84af-c180060097d3'),
  estevan: paper('Estevan', 2015, '93b8e3a3-ae3b-481f-aba4-e637db2d0f8a'),
  kumar: paper('Kumar', 2025, '1d43ea19-ab56-483d-aebd-d950e2d0fdf5'),
  fransson: paper('Fransson', 2018, '3b259252-6ac0-45b7-82df-c0e99e5c88d7'),
  hamad: paper('Hamad', 2025, 'a2250499-cf99-4b9f-bfac-daefc6189486'),
  ferioli: paper('Ferioli', 2025, 'ec3d3f5a-8460-46aa-900f-49b2d770bc94'),
  pernigoni: paper('Pernigoni', 2024, '5312683e-d49f-488c-b2fb-113f16c3be35'),
  lieberman: paper('Lieberman', 2006, 'd5d860d5-f646-4d56-99df-307d5041830d'),
  bartlett: paper('Bartlett', 2013, '9ebf21f9-8b72-4ec6-ac27-dace2d739f1d'),
  bijker: paper('Bijker', 2002, '2fbe0fde-965f-47f5-bd00-6a311a08a6a4'),
  wang: paper('Wang', 2025, '60608ca6-2d7c-469b-86fe-c18f2080fdc8'),
  burnfield: paper('Burnfield', 2009, '71a84b54-8460-4d44-9af7-102ab3afbdd9'),
  eken: paper('Eken', 2020, '219d7b88-91bb-46d6-ad8a-d63e10be865e'),
  turpin: paper('Turpin', 2016, '9c568918-7864-437b-ba65-3ec2e0fd7314'),
  wilson: paper('Wilson', 1988, '81e7c529-cf0e-4063-9486-a7de7c73ae45'),
  figueiredo: paper('Figueiredo', 2013, '85dae535-f499-4cc1-8033-4ddee19651ec'),
  mccann: paper('McCann', 2023, 'a2a48599-de06-4b38-80e6-134f25bb70a7'),
  guo: paper('Guo', 2019, 'd9667c17-2a2e-49fd-b544-df30ba8f3ab5'),
  freitas: paper('Freitas', 2023, '10b7cd77-f474-4198-9851-b7f5a3c7b49a'),
  marta: paper('Marta', 2015, '98089938-20e2-4de0-b167-098cd3c8eef1'),
  watkins: paper('Watkins', 1996, 'f6e8793e-ea3b-4270-a9ff-4089a5216370'),
  alhammoud: paper('Alhammoud', 2022, 'f5a5bd0e-51f1-4e64-9b09-bf956d6df870'),
  hermann: paper('Hermann', 2023, 'ad1a20bb-0be9-4cd8-9281-1e8a4b92c0c7'),
  mullerpatan: paper('Mullerpatan', 2020, '26e203d5-e7cd-4344-a124-377df1c300ce'),
  lee: paper('Lee', 2021, '25692dd6-e38b-47ef-a5f6-101302242ffa'),
  bongiorno: {
    who: 'Bongiorno et al.',
    year: 2024,
    url: 'https://iris.unive.it/retrieve/2d1c27e6-a673-4ba2-801d-0e9b88e318c1/08_2024_Bongiorno%20et%20al._MDPIsensors.pdf',
  },
  grappling: { who: 'Sports 12(3)', year: 2024, url: 'https://mdpi.com/2075-4663/12/3/66' },
  // Ejercicios
  delgado: paper('Delgado', 2019, 'ebfca322-a607-43e3-ab49-e02caf70c47a'),
  araujo: paper('Araujo', 2023, 'e650f9ef-b101-4048-8af0-d014d9d21b7b'),
  martinPress: paper('Martín-Fuentes', 2020, '37baf4fa-db54-4afb-943c-2a096ea906ac'),
  martinDead: paper('Martín-Fuentes', 2020, '83966fc9-7d05-4c5b-b1d9-a872992e73b0'),
  andersen: paper('Andersen', 2017, '6c3a5016-24a3-41e5-aa08-2e818621e9d0'),
  krauseThrust: paper('Krause Neto', 2019, 'f4993c55-82a1-45ad-aba5-4ae3e33c5880'),
  krauseGlute: paper('Krause Neto', 2020, '0cd74971-99bc-4d1e-b42d-9d4bceadd801'),
  stien: paper('Stien', 2021, '1183ea3d-a7d9-4422-a15f-1f0c661ae538'),
  llurda: paper('Llurda-Almuzara', 2021, '0f919dc0-389f-4db8-ad53-d88f015ecab3'),
  sahinis: paper('Sahinis', 2025, 'e943c4ab-8779-4038-8a99-b40cb1399c18'),
  kinoshita: paper('Kinoshita', 2023, '4f3e5dae-531b-431a-9f95-0ab9402d3be5'),
  stastny: paper('Šťastný', 2017, '36b07bb0-8de0-48f6-81a5-ceff6afcdb21'),
  ridao: paper('Rodríguez-Ridao', 2020, '9868ea10-7c9e-4eba-9b2e-57030a1beee0'),
  kowalski: paper('Kowalski', 2021, 'be745763-06c5-4ad2-a6af-40f02c6748b7'),
  intziegianni: paper('Intziegianni', 2026, '086bda90-c800-48a1-a558-06c85ed48307'),
  mckenzie: paper('McKenzie', 2022, '02f6f32d-17f4-414a-a7d8-99913d47a808'),
  padovanPress: paper('Padovan', 2025, '69032879-7eee-46a6-b842-2ea42ec5427b'),
  campos: paper('Campos', 2020, '0c60d1fb-7e1a-4d3e-9511-65a235e0a6da'),
  coratellaRaise: paper('Coratella', 2020, '3bd9367e-ebc8-41e4-aba0-da23170e2f4e'),
  coratellaCurl: paper('Coratella', 2023, '515e2096-0d59-458d-ba13-835f373e0b2a'),
  doma: paper('Doma', 2013, '69f50639-e326-4560-87c7-e225586ad241'),
  padovanRow: paper('Padovan', 2025, 'a97e649f-9beb-4d71-b4f0-16872a236a73'),
  boehler: { ...paper('Boehler', 2011, '54e2c2e5-2274-4f6a-b451-8318d92f5d42'), who: 'Boehler' },
  walker: paper('Walker', 2023, 'ad695c33-91ca-4f60-b98f-7d7703a696e4'),
  oliva: paper('Oliva-Lozano', 2020, '15b52f84-e36c-4259-b4ee-0cfad24ed22b'),
  ellestad: paper('Ellestad', 2024, '52978dfb-0a4f-4bfb-b38c-d0dd0db087eb'),
  mcgill: paper('McGill', 2011, '6c8050ca-049d-425e-bdc2-3f51fd9d09e3'),
  delmonte: paper('Del Monte', 2017, 'c0fb0657-6331-4a55-bf72-bbc116a7f58b'),
} satisfies Record<string, Study>;

export type StudyId = keyof typeof STUDIES;

/** Cuánto trabaja cada músculo, de 0 a 1, y qué lo respalda. Sin estudios es un criterio de Loop. */
export interface Impact {
  load: Record<string, number>;
  /** Lo que vio el estudio, en una o dos frases. */
  text?: string;
  studies: StudyId[];
}

export type ImpactLevel = 'alto' | 'medio' | 'bajo';
export const impactLevel = (w: number): ImpactLevel => (w >= 0.75 ? 'alto' : w >= 0.5 ? 'medio' : 'bajo');

/** De mayor a menor, sin los ceros. */
export const ranked = (load: Record<string, number>) =>
  Object.entries(load)
    .filter(([, w]) => w > 0)
    .sort((a, b) => b[1] - a[1]);
