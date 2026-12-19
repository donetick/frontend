import { Sheet, Typography } from '@mui/joy'

/** A state that changes what the whole task means right now. */
const StatusBanner = ({ children, color = 'neutral', icon, title }) => (
  <Sheet
    variant='soft'
    color={color}
    role='status'
    sx={{
      alignItems: 'center',
      borderRadius: 'md',
      display: 'flex',
      gap: 1.5,
      mb: 1,
      px: 1.5,
      py: 1.25,
    }}
  >
    {icon}
    {/* Ink, not the banner's own hue: yellow on yellow is unreadable. */}
    <div>
      <Typography level='title-sm' sx={{ color: 'text.primary' }}>
        {title}
      </Typography>
      {children && (
        <Typography level='body-sm' sx={{ color: 'text.primary' }}>
          {children}
        </Typography>
      )}
    </div>
  </Sheet>
)

export default StatusBanner
