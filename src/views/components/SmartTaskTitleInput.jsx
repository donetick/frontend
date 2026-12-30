import './SmartTaskTitleInput.css'

import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import AutocompleteDropdown from '../TestView/AutocompleteDropdown'
import MatchAction from './quickAdd/MatchAction'

// Keys that only move the caret.
const CARET_KEYS = [
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'End',
  'Home',
]
// Lines are a little taller than the boxes of the words on them.
const TAP_SLOP = 4

const renderHighlightedText = (text, cursorPosition) => {
  const parts = []
  let lastIndex = 0

  const regex = /(Tomorrow)|(Every\s+\d+\s+\w+s?)|(#\w+)|(P\d+)/gi
  let match

  while ((match = regex.exec(text)) !== null) {
    const matchedText = match[0]
    const matchIndex = match.index

    if (matchIndex > lastIndex) {
      parts.push(text.substring(lastIndex, matchIndex))
    }

    let className = ''
    if (matchedText.toLowerCase() === 'tomorrow') {
      className = 'highlight-date'
    } else if (matchedText.toLowerCase().startsWith('every')) {
      className = 'highlight-repeat'
    } else if (matchedText.startsWith('#')) {
      className = 'highlight-label'
    } else if (matchedText.startsWith('P')) {
      className = 'highlight-priority'
    }

    parts.push(
      <span key={matchIndex} className={className}>
        {matchedText}
      </span>,
    )

    lastIndex = regex.lastIndex
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex))
  }

  return parts
}

const SmartTaskTitleInput = ({
  autoFocus,
  customRenderer,
  inputRef,
  matches = [],
  onChange,
  onEnterPressed,
  onShiftEnterPressed,
  onToggleMatch,
  placeholder,
  suggestions,
  value,
}) => {
  const { t } = useTranslation('chores')
  const titleInputRef = useRef(null)
  useImperativeHandle(inputRef, () => titleInputRef.current, [])
  const [cursorPosition, setCursorPosition] = useState(value?.length)
  const dropdownRef = useRef(null)
  const [lastWord, setLastWord] = useState('')
  const [suggestionTrigger, setSuggestionTrigger] = useState('P')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0)
  const containerRef = useRef(null)
  // The match whose action is open. It belongs to this exact text, so it never
  // outlives a change made from outside.
  const [opened, setOpened] = useState(null)
  const openMatch =
    !showSuggestions && opened?.text === value
      ? matches.find(({ start }) => start === opened.start)
      : undefined

  useEffect(() => {
    // set focus on the input when the component is mounted:
    if (titleInputRef.current) {
      titleInputRef.current.focus()
      titleInputRef.current.setSelectionRange(cursorPosition, cursorPosition)
    }
  }, [])
  const handleSuggestionChange = text => {
    // show the menu when the last word starts with a configured trigger
    // character (e.g. '@', '#', '!', '*')
    const lastWord = text.split(/\s+/).pop()
    if (lastWord && suggestions?.[lastWord[0]]) {
      setSuggestionTrigger(lastWord[0])
      // last word without the first character:
      setLastWord(lastWord.slice(1))
      setSelectedSuggestionIndex(0)
      setShowSuggestions(true)
    } else {
      setShowSuggestions(false)
    }
  }

  const handleTextareaChange = e => {
    const { selectionStart, value: nextValue } = e.target
    // Only the word at the caret can complete, also when editing mid-text.
    handleSuggestionChange(nextValue.slice(0, selectionStart))
    onChange(nextValue, selectionStart)
    setCursorPosition(selectionStart)
    setOpened(null)
  }

  const selectSuggestionText = suggestionValue => {
    const newValue = `${value.slice(0, cursorPosition - lastWord.length)}${suggestionValue} ${value.slice(cursorPosition)}`
    const newCursorPosition =
      cursorPosition - lastWord.length + suggestionValue.length + 1
    onChange(newValue, newCursorPosition)
    titleInputRef.current.value = newValue

    setShowSuggestions(false)

    setCursorPosition(newCursorPosition)
    titleInputRef.current.setSelectionRange(
      newCursorPosition,
      newCursorPosition,
    )
  }

  const handleTextareaKeyDown = e => {
    if (openMatch) handleActionEscape(e)
    if (showSuggestions) {
      const activeSuggestions = suggestions[suggestionTrigger]
      const currentSuggestions = activeSuggestions.options.filter(option => {
        if (typeof option === 'string') {
          return option.toLowerCase().includes(lastWord.toLowerCase())
        }
        return option[activeSuggestions.display]
          .toLowerCase()
          .includes(lastWord.toLowerCase())
      })

      const trimmedWord = lastWord.trim()
      const hasExactMatch = currentSuggestions.some(option => {
        const optionText = activeSuggestions.display
          ? option[activeSuggestions.display]
          : option
        return optionText.toLowerCase() === trimmedWord.toLowerCase()
      })
      const showCreateOption =
        activeSuggestions.creatable && trimmedWord.length > 0 && !hasExactMatch
      const optionCount = currentSuggestions.length + (showCreateOption ? 1 : 0)

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        if (optionCount === 0) return
        const newIndex =
          e.key === 'ArrowDown'
            ? (selectedSuggestionIndex + 1) % optionCount
            : (selectedSuggestionIndex - 1 + optionCount) % optionCount
        setSelectedSuggestionIndex(newIndex)
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        if (
          showCreateOption &&
          selectedSuggestionIndex === currentSuggestions.length
        ) {
          e.preventDefault()
          selectSuggestionText(trimmedWord)
          activeSuggestions.onCreate?.(trimmedWord)
          return
        }

        const selectedSuggestion = currentSuggestions[selectedSuggestionIndex]
        const suggestionValue = activeSuggestions.display
          ? selectedSuggestion?.[activeSuggestions.display]
          : selectedSuggestion

        if (suggestionValue) {
          e.preventDefault()
          selectSuggestionText(suggestionValue)
        }
      } else if (e.key === 'Escape') {
        e.preventDefault()
        setShowSuggestions(false)
      }
    } else {
      if (e.key === 'Enter') {
        // Cmd/Ctrl+Enter is handled by a window-level shortcut (create &
        // close) — leave it alone here so that handler is the only one to
        // fire, instead of this one creating-and-continuing at the same time.
        if (e.ctrlKey || e.metaKey) return
        e.preventDefault()
        if (e.shiftKey) {
          if (onShiftEnterPressed) {
            onShiftEnterPressed(value)
          }
        } else if (onEnterPressed) {
          onEnterPressed(value)
        }
      }
    }

    const currentPos = e.target.selectionStart
    setCursorPosition(currentPos)
  }

  const showAction = match =>
    setOpened(match ? { start: match.start, text: value } : null)

  // Phones move the caret to the edge of a tapped word, so it doesn't tell
  // which word that was.
  const findTappedMatch = ({ clientX, clientY }) =>
    matches.find(({ start }) =>
      [
        ...(dropdownRef.current
          .querySelector(`[data-start="${start}"]`)
          ?.getClientRects() || []),
      ].some(
        ({ bottom, left, right, top }) =>
          clientX >= left &&
          clientX <= right &&
          clientY >= top - TAP_SLOP &&
          clientY <= bottom + TAP_SLOP,
      ),
    )

  const handleTextareaClick = e => {
    const currentPos = e.target.selectionStart
    setCursorPosition(currentPos)
    const match = findTappedMatch(e)
    if (match) setShowSuggestions(false)
    showAction(match)
  }

  const handleTextareaKeyUp = e => {
    if (!CARET_KEYS.includes(e.key) || e.nativeEvent.isComposing) return
    if (showSuggestions) return
    const { selectionEnd, selectionStart: caret } = e.target
    setCursorPosition(caret)
    showAction(
      caret === selectionEnd &&
        matches.find(({ end, start }) => start <= caret && caret <= end),
    )
  }

  const handleActionEscape = e => {
    if (e.key !== 'Escape') return
    // Only the action closes, not the dialog around it.
    e.preventDefault()
    e.stopPropagation()
    titleInputRef.current.focus()
    setOpened(null)
  }

  const handleActionClick = () => {
    titleInputRef.current.focus()
    setOpened(null)
    onToggleMatch(openMatch)
  }

  const handleBlur = e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpened(null)
  }

  const handleDisplayClick = e => {
    const range = document.caretRangeFromPoint(e.clientX, e.clientY)
    if (range) {
      const offset = range.startOffset
      setCursorPosition(offset)

      if (titleInputRef.current) {
        titleInputRef.current.focus()
        titleInputRef.current.setSelectionRange(offset, offset)
      }
    }
  }

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative' }}
      onBlur={handleBlur}
    >
      <div className='task-input'>
        <textarea
          ref={titleInputRef}
          autoFocus={autoFocus}
          aria-label={t('taskEditor.taskName2')}
          rows={1}
          value={value}
          onChange={handleTextareaChange}
          onKeyDown={handleTextareaKeyDown}
          onKeyUp={handleTextareaKeyUp}
          onClick={handleTextareaClick}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            zIndex: 1,
            resize: 'none',
            overflow: 'hidden',
            padding: 0,
            boxSizing: 'border-box',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            // Every text style must match the display below, or the caret
            // drifts away from the letters.
            font: 'inherit',
            letterSpacing: 'inherit',
            backgroundColor: 'transparent',
            color: 'transparent',
            caretColor: 'var(--joy-palette-text-primary)',
            border: 'none',
            outline: 'none',
          }}
        />
        <div
          className='smart-task-display smart-task-common'
          ref={dropdownRef}
          style={{
            position: 'relative',
            zIndex: 1,
            minHeight: '1.2em',
            padding: 0,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontFamily: 'inherit',
            fontSize: 'inherit',
            lineHeight: 'inherit',
          }}
          onClick={handleDisplayClick}
        >
          {placeholder && !value && (
            <span
              style={{
                pointerEvents: 'none',
                color: 'var(--joy-palette-text-tertiary, #9fa6ad)',
              }}
            >
              {placeholder}
            </span>
          )}
          {customRenderer
            ? customRenderer
            : renderHighlightedText(value, cursorPosition)}
          {/* Zero-width space to maintain consistent height */}
          &#8203;
        </div>
      </div>
      {/* Outside the input, which clips what sticks out of it. */}
      <div role='status'>
        {openMatch && (
          <MatchAction
            containerRef={containerRef}
            match={openMatch}
            word={value.slice(openMatch.start, openMatch.end)}
            onClick={handleActionClick}
            onKeyDown={handleActionEscape}
          />
        )}
      </div>
      {showSuggestions && (
        <AutocompleteDropdown
          currentValue={lastWord}
          suggestions={suggestions[suggestionTrigger]}
          selectedIndex={selectedSuggestionIndex}
          onMouseEnterSuggestion={index => {
            setSelectedSuggestionIndex(index)
          }}
          onSelectSuggestion={suggestion => {
            const suggestionValue = suggestions[suggestionTrigger].display
              ? suggestion[suggestions[suggestionTrigger].display]
              : suggestion
            // Same insertion path as keyboard selection: replace the partial
            // word typed after the trigger instead of inserting alongside it
            titleInputRef?.current?.focus()
            selectSuggestionText(suggestionValue)
          }}
          onCreateSuggestion={name => {
            selectSuggestionText(name)
            suggestions[suggestionTrigger].onCreate?.(name)
          }}
          parentRefer={dropdownRef}
        />
      )}
    </div>
  )
}

export default SmartTaskTitleInput
