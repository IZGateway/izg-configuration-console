import * as React from 'react'
import {
  Box,
  Button,
  CardContent,
  Drawer,
  TextField,
  Typography,
} from '@mui/material'
import desttypehelper from '../../lib/desttypehelper'
import { Destination } from '../../lib/type/Destination'

interface ConnectionDetailProps {
  destination: Destination
  open: boolean
  display: (isOpen: boolean) => void
}

const ConnectionInfoDetail = ({
  destination,
  open,
  display,
}: ConnectionDetailProps) => {
  return (
    <div>
      <Drawer
        sx={{ zIndex: 1300 }}
        anchor={'right'}
        open={open}
        onClose={display}
      >
        <CardContent id="detailDrawer">
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '96vh',
            }}
          >
            <Box>
              <Typography
                variant="h2"
                id="title"
                sx={{
                  fontSize: '28px',
                }}
              >
                <strong>Connection Info</strong>
              </Typography>
              <Typography
                variant="body1"
                sx={{
                  pt: 2,
                  pb: 2,
                }}
              >
                View connection information below. Editing is not available on
                this panel.
              </Typography>
              <Box
                sx={{
                  display: 'flex',
                  gap: 2,
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <Typography variant="body1">
                  <strong> Configuration Fields </strong>
                </Typography>
                <Box
                  sx={{
                    display: 'flex',
                    gap: 2,
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <TextField
                    id="organization"
                    label="Organization"
                    variant="filled"
                    disabled
                    defaultValue={destination.jurisdiction.description}
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />

                  <TextField
                    id="type"
                    label="Type of Connection"
                    variant="filled"
                    disabled
                    defaultValue={desttypehelper.destTypeFormattedToSyncWithApi(
                      destination.destinationType.type
                    )}
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />
                  <TextField
                    id="url"
                    label="Endpoint URL"
                    variant="filled"
                    disabled
                    defaultValue={destination.destUri}
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 2,
                  }}
                >
                  <TextField
                    id="username"
                    label="Username"
                    variant="filled"
                    disabled
                    defaultValue={destination.username}
                    fullWidth
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />

                  <TextField
                    id="facilityId"
                    label="Facility ID"
                    variant="filled"
                    disabled
                    defaultValue={destination.facilityId}
                    fullWidth
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />
                </Box>

                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 2,
                  }}
                >
                  <TextField
                    id="msh3"
                    label="MSH-3"
                    variant="filled"
                    disabled
                    defaultValue={destination.MSH3}
                    fullWidth
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />

                  <TextField
                    id="msh4"
                    label="MSH-4"
                    variant="filled"
                    disabled
                    defaultValue={destination.MSH4}
                    fullWidth
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />
                </Box>

                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 2,
                  }}
                >
                  <TextField
                    id="msh5"
                    label="MSH-5"
                    variant="filled"
                    disabled
                    defaultValue={destination.MSH5}
                    fullWidth
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />

                  <TextField
                    id="msh6"
                    label="MSH-6"
                    variant="filled"
                    disabled
                    defaultValue={destination.MSH6}
                    fullWidth
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />
                </Box>

                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 2,
                  }}
                >
                  <TextField
                    id="msh11"
                    label="MSH-11"
                    variant="filled"
                    disabled
                    defaultValue={destination.MSH11}
                    fullWidth
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />
                  <TextField
                    id="msh22"
                    label="MSH-22"
                    variant="filled"
                    disabled
                    defaultValue={destination.MSH22}
                    fullWidth
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 2,
                  }}
                >
                  <TextField
                    id="rxa11"
                    label="RXA-11"
                    variant="filled"
                    disabled
                    defaultValue={destination.RXA11}
                    fullWidth
                    slotProps={{
                      input: {
                        readOnly: true,
                      },
                    }}
                  />
                </Box>

                {/*     
       
        ** Below is a pre built password hider will be used on additional pages **

        <TextField
              id="password"
              label="Password"
              variant="filled"
              disabled
              defaultValue={data.password}
              InputProps={{
                readOnly: true,
                endAdornment: (
                  <IconButton
                    aria-label="toggle password visibility"
                    onClick={handleClickShowPassword}
                    onMouseDown={handleMouseDownPassword}
                    edge="end"
                  >
                    {showPassword ? <VisibilityOff /> : <Visibility />}
                  </IconButton>
                ),
              }}
              type={showPassword ? 'text' : 'password'}
            />
        */}
              </Box>
            </Box>
            <Box
              sx={{
                pt: 4,
                textAlign: 'center',
              }}
            >
              <Button
                id="closeDetail"
                color="primary"
                variant="outlined"
                fullWidth
                onClick={() => display(open)}
                sx={{
                  borderRadius: '30px',
                }}
              >
                CLOSE
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Drawer>
    </div>
  )
}

export default ConnectionInfoDetail
// sx={{marginTop: 2, borderRadius: "30px", textTransform: 'none'}}
