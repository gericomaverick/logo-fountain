/** Story 6.6 UI half: the brief's sections and field labels, as Next's `briefSections` (lib/brief.ts:75-300), for reading a submitted brief. Reused by the 6.5 wizard review step. */
export type BriefSectionView = { id: string; title: string; fields: { key: string; label: string }[] };

export const BRIEF_SECTIONS: BriefSectionView[] = [
    { id: 'brand-core', title: 'Brand foundations', fields: [
        { key: 'brandName', label: 'Brand name' },
        { key: 'tagline', label: 'Tagline / strapline' },
        { key: 'industry', label: 'Industry' },
        { key: 'offerSummary', label: 'What do you sell or offer?' },
    ] },
    { id: 'audience-goals', title: 'Audience & objectives', fields: [
        { key: 'audiencePrimary', label: 'Primary target audience' },
        { key: 'audienceSecondary', label: 'Secondary audience (optional)' },
        { key: 'businessGoals', label: 'What should this logo help achieve?' },
    ] },
    { id: 'creative-direction', title: 'Creative direction', fields: [
        { key: 'brandPersonality', label: 'Brand personality' },
        { key: 'styleDirection', label: 'Style direction' },
        { key: 'colorPreferences', label: 'Colour preferences' },
        { key: 'mustInclude', label: 'Must include' },
        { key: 'avoidanceNotes', label: 'Avoid / anti-goals' },
    ] },
    { id: 'practical-context', title: 'Practical context', fields: [
        { key: 'usageContexts', label: 'Where will this logo be used most?' },
        { key: 'deliverablesContext', label: 'Deliverable context (optional)' },
        { key: 'competitors', label: 'Competitors or references' },
        { key: 'additionalNotes', label: 'Anything else we should know?' },
    ] },
];
