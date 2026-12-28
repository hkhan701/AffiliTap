import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
  badge?: React.ReactNode;
  description?: string;
  action?: React.ReactNode;
}

interface DropdownProps {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  leadingIcon?: React.ReactNode;
  triggerClassName?: string;
  chevronClassName?: string;
  menuClassName?: string;
  optionClassName?: string;
  fullWidth?: boolean;
  disabled?: boolean;
}

export default function Dropdown({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = 'Select',
  leadingIcon,
  triggerClassName = '',
  chevronClassName = 'h-4 w-4 text-gray-500',
  menuClassName = '',
  optionClassName = 'text-xs',
  fullWidth = false,
  disabled = false,
}: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [alignRight, setAlignRight] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || fullWidth || !triggerRef.current || !menuRef.current) return;

    const triggerRect = triggerRef.current.getBoundingClientRect();
    const menuWidth = menuRef.current.offsetWidth;
    const viewportWidth = document.documentElement.clientWidth;

    setAlignRight(triggerRect.left + menuWidth > viewportWidth - 12 && triggerRect.right - menuWidth >= 12);
  }, [isOpen, fullWidth]);

  useEffect(() => {
    if (!isOpen || highlightedIndex < 0 || !menuRef.current) return;
    const item = menuRef.current.children[highlightedIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, highlightedIndex]);

  const openMenu = () => {
    if (disabled || options.length === 0) return;
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setIsOpen(true);
  };

  const selectOption = (optionValue: string) => {
    onChange(optionValue);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (disabled || options.length === 0) return;

    if (!isOpen) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
        break;
      case 'ArrowDown':
        event.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % options.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
        break;
      case 'Home':
        event.preventDefault();
        setHighlightedIndex(0);
        break;
      case 'End':
        event.preventDefault();
        setHighlightedIndex(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (highlightedIndex >= 0 && options[highlightedIndex]) {
          selectOption(options[highlightedIndex].value);
        }
        break;
      case 'Tab':
        setIsOpen(false);
        break;
      default:
        break;
    }
  };

  return (
    <div ref={containerRef} className={`relative ${fullWidth ? 'w-full' : 'inline-block'}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled || options.length === 0}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`flex items-center transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-60 ${
          fullWidth ? 'w-full justify-between' : 'justify-between'
        } ${triggerClassName}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {leadingIcon && <span className="flex shrink-0 items-center">{leadingIcon}</span>}
          <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
          {selectedOption?.badge && (
            <span className="flex shrink-0 items-center">{selectedOption.badge}</span>
          )}
        </span>
        <ChevronDown
          className={`shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''} ${chevronClassName}`}
        />
      </button>

      {isOpen && (
        <ul
          ref={menuRef}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-blue-100 bg-white p-1.5 shadow-lg shadow-blue-900/10 ${
            fullWidth
              ? 'left-0 right-0 w-full'
              : `${alignRight ? 'right-0' : 'left-0'} min-w-[160px] max-w-[calc(100vw-2.5rem)] w-max`
          } ${menuClassName}`}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isHighlighted = index === highlightedIndex;

            return (
              <li
                key={`${option.value}-${index}`}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightedIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectOption(option.value)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 transition-colors ${optionClassName} ${
                  isSelected
                    ? 'bg-blue-50 font-semibold text-blue-700'
                    : isHighlighted
                      ? 'bg-gray-100 text-gray-900'
                      : 'font-medium text-gray-700 hover:bg-gray-100'
                }`}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{option.label}</span>
                  {option.description && (
                    <span className="truncate text-[11px] font-normal text-gray-500">
                      {option.description}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {option.badge}
                  {option.action}
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
