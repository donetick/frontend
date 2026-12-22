import { forwardRef } from 'react'
import { useTranslation } from 'react-i18next'

import RichTextField from '../../components/richText/RichTextField'

/** A new task's description, typed straight into the page. */
const DraftDescription = forwardRef((props, ref) => {
  const { t } = useTranslation('chores')
  return (
    <RichTextField
      {...props}
      ref={ref}
      inline
      entityType='chore_description'
      placeholder={t('choreView.addDescription')}
    />
  )
})

DraftDescription.displayName = 'DraftDescription'

export default DraftDescription
