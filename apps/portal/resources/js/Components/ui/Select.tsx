import { ListBox, Select as HeroSelect } from '@heroui/react';

import { useFieldControl } from '@/Components/ui/Field';

/**
 * UX §11 Select★ (HeroUI v3 / React Aria, trial): default · focus · error · disabled · read-only.
 * Inside a <Field>: the trigger takes the Field's id, so the label names it. Read-only shows the
 * value, stays focusable, and never opens or changes.
 */
/** React Aria's selection key (string | number); declared here, as react-aria-components is only a HeroUI dependency. */
type Key = string | number;

export type SelectOption = { value: string; label: string; disabled?: boolean };

type Props = {
    options: readonly SelectOption[];
    value?: string | undefined;
    defaultValue?: string;
    onValueChange?: (value: string) => void;
    placeholder?: string;
    name?: string;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    onBlur?: () => void;
};

export function Select({
    options,
    value,
    defaultValue,
    onValueChange,
    placeholder = 'Choose an option',
    name,
    disabled,
    readOnly = false,
    required,
    onBlur,
}: Props) {
    const { invalid, id, ...aria } = useFieldControl();
    const controlled = value !== undefined ? { selectedKey: value || null } : {};
    return (
        <HeroSelect
            {...controlled}
            {...(defaultValue !== undefined ? { defaultSelectedKey: defaultValue } : {})}
            onSelectionChange={(key: Key | null) => {
                if (!readOnly && key !== null) onValueChange?.(String(key));
            }}
            {...(readOnly ? { isOpen: false } : {})}
            placeholder={placeholder}
            fullWidth
            isInvalid={invalid}
            {...(name !== undefined ? { name } : {})}
            isDisabled={Boolean(disabled)}
            isRequired={Boolean(required)}
            onBlur={onBlur}
            disabledKeys={options.filter((o) => o.disabled).map((o) => o.value)}
        >
            {/* React Aria renders a button named by the current value. Like the select-only combobox
                pattern (and the old Radix trigger), ours is a combobox named by the Field's <label for>,
                with its value as content; aria-invalid and aria-readonly are filtered by React Aria, so
                they are added back on the native element. */}
            <HeroSelect.Trigger
                id={id}
                className="min-h-11"
                render={({ 'aria-labelledby': _valueId, ...dom }) => (
                    <button
                        {...dom}
                        {...aria}
                        role="combobox"
                        aria-expanded={dom['aria-expanded']}
                        aria-controls={dom['aria-controls']}
                        aria-readonly={readOnly || undefined}
                    />
                )}
            >
                <HeroSelect.Value />
                <HeroSelect.Indicator />
            </HeroSelect.Trigger>
            <HeroSelect.Popover>
                <ListBox>
                    {options.map((o) => (
                        <ListBox.Item key={o.value} id={o.value} textValue={o.label} className="min-h-11">
                            {o.label}
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    ))}
                </ListBox>
            </HeroSelect.Popover>
        </HeroSelect>
    );
}
