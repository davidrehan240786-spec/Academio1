import React, { useEffect, useMemo, useState } from 'react';
import { IconChevronDown as ChevronDown } from '@tabler/icons-react';
import { buildDepartmentDropdownOptions } from '../../constants/departments';
import { useApp } from '../../context/AppContext';

interface DepartmentSelectFieldProps {
  id?: string;
  value: string;
  onChange: (department: string) => void;
  required?: boolean;
  disabled?: boolean;
  selectClassName?: string;
  inputClassName?: string;
  showChevron?: boolean;
  placeholder?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}

export const DepartmentSelectField: React.FC<DepartmentSelectFieldProps> = ({
  id,
  value,
  onChange,
  required = true,
  disabled = false,
  selectClassName = 'w-full px-3 py-2 bg-gray-50 text-slate-900 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs',
  inputClassName = 'w-full px-3 py-2 bg-gray-50 text-slate-900 placeholder:text-slate-400 border border-gray-200 rounded-xl focus:outline-none focus:bg-white text-xs',
  showChevron = false,
  placeholder = 'Select Department',
  onFocus,
  onBlur,
}) => {
  const { academicConfig } = useApp();
  const departmentOptions = useMemo(
    () => buildDepartmentDropdownOptions(academicConfig?.departments),
    [academicConfig?.departments]
  );
  const presetOptions = useMemo(
    () => departmentOptions.filter((d) => d !== 'Others'),
    [departmentOptions]
  );

  const trimmed = (value || '').trim();
  const isPreset = (val: string) => presetOptions.includes(val);
  const isCustomInitial = Boolean(trimmed) && !isPreset(trimmed);
  const [isOtherSelected, setIsOtherSelected] = useState<boolean>(isCustomInitial);

  useEffect(() => {
    const nextTrimmed = (value || '').trim();
    if (isPreset(nextTrimmed)) {
      setIsOtherSelected(false);
    } else if (nextTrimmed !== '') {
      setIsOtherSelected(true);
    }
  }, [value, presetOptions]);

  const selectValue = isOtherSelected
    ? 'Others'
    : isPreset(trimmed)
    ? trimmed
    : '';

  const customInputValue = trimmed === 'Others' ? '' : value;

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const chosen = e.target.value;
    if (chosen === 'Others') {
      setIsOtherSelected(true);
      // Clear until the user enters their custom department name
      onChange('');
    } else {
      setIsOtherSelected(false);
      onChange(chosen);
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <select
          id={id}
          value={selectValue}
          onChange={handleSelectChange}
          onFocus={onFocus}
          onBlur={onBlur}
          required={required}
          disabled={disabled}
          className={selectClassName}
        >
          <option value="" disabled>
            {placeholder}
          </option>
          {departmentOptions.map((dept) => (
            <option key={dept} value={dept}>
              {dept}
            </option>
          ))}
        </select>
        {showChevron && (
          <ChevronDown
            size={14}
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400"
          />
        )}
      </div>

      {isOtherSelected && (
        <div>
          <label
            htmlFor={id ? `${id}-custom` : undefined}
            className="block text-[11px] font-bold text-gray-700 mb-1"
          >
            Enter Department Name {required ? '*' : ''}
          </label>
          <input
            id={id ? `${id}-custom` : undefined}
            type="text"
            required={required}
            disabled={disabled}
            placeholder="Enter Department Name"
            value={customInputValue}
            onChange={(e) => onChange(e.target.value)}
            onFocus={onFocus}
            onBlur={onBlur}
            className={inputClassName}
          />
        </div>
      )}
    </div>
  );
};
