import { BRIEF_SECTIONS } from '@/lib/brief';

/** The submitted brief, read-only: every answer by section, labels as Next, line breaks kept, "—" for an empty answer. Reused by the wizard's review step (6.5). */
export function BriefDocument({ answers, headingLevel = 2 }: { answers: Record<string, string | undefined>; headingLevel?: 2 | 3 }) {
    const Heading = headingLevel === 2 ? 'h2' : 'h3';
    return (
        <div className="flex flex-col gap-6">
            {BRIEF_SECTIONS.map((section) => (
                <section key={section.id} aria-labelledby={`brief-${section.id}`}>
                    <Heading id={`brief-${section.id}`} className="text-lg font-semibold text-fg">
                        {section.title}
                    </Heading>
                    <dl className="mt-3 flex flex-col gap-4">
                        {section.fields.map((field) => (
                            <div key={field.key}>
                                <dt className="text-sm font-medium text-fg-2">{field.label}</dt>
                                <dd className="whitespace-pre-wrap text-base text-fg">{answers[field.key]?.trim() ? answers[field.key] : '—'}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            ))}
        </div>
    );
}
