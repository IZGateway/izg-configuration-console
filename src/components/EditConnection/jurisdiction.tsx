import * as React from 'react'
import {
  Card,
  CardHeader,
  CardContent,
  Divider,
  TextField,
  Typography,
} from '@mui/material'

interface jurisdictionProps {
  jurisdictionName: string
  destType: string
}

const Jurisdiction = (props: jurisdictionProps) => {
  return (
    <>
      <Card sx={{ minWidth: '100%', borderRadius: '0px 0px 30px 30px' }}>
        <CardHeader
          title={
            <Typography component="h2" sx={{ fontWeight: 'bold' }} variant="h6">
              Review the Organization to get started
            </Typography>
          }
        />
        <Divider />
        <CardContent>
          <div>
            Within this section, you can review the Organization of your
            selected connection. It&apos;s important to make sure that the
            Organization is correct, as any changes made will impact the
            selected connection.
          </div>
          <TextField
            id="organization"
            label="Organization"
            variant="filled"
            fullWidth
            disabled
            defaultValue={props.jurisdictionName}
            sx={{ marginTop: 1 }}
            slotProps={{
              input: {
                readOnly: true,
              },
            }}
          />
        </CardContent>
      </Card>
      <Card
        sx={{
          minWidth: '100%',
          marginTop: 5,
          borderRadius: '0px 0px 30px 30px',
        }}
      >
        <CardHeader
          title={
            <Typography component="h2" sx={{ fontWeight: 'bold' }} variant="h6">
              Review the type of connection
            </Typography>
          }
        />
        <Divider />
        <CardContent>
          <div>
            Within this section, you can review the type of connection you have,
            such as production or test
          </div>
          <TextField
            id="connectionType"
            label="Type Of Connection"
            variant="filled"
            fullWidth
            disabled
            defaultValue={props.destType}
            sx={{ marginTop: 1 }}
            slotProps={{
              input: {
                readOnly: true,
              },
            }}
          />
        </CardContent>
      </Card>
    </>
  )
}

export default Jurisdiction
