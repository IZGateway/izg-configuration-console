import React from 'react'
import { render } from '@testing-library/react'
import MaintenanceDialog from './maintenanceDialog'
import CombinedContext from '../../contexts/app'

describe('MaintenanceDialog component', () => {
  const combinedContextValueMock = {
    pageSize: 0,
    setPageSize: jest.fn(),
    isChangePasswordClicked: true,
    setIsChangePasswordClicked: jest.fn(),
    clearValue: jest.fn(),
    alert: { level: '', message: '' },
    setAlert: jest.fn(),
  }
  it('renders correctly', () => {
    const handleClose = jest.fn()
    const { getByText, getByTestId, getByRole, getByLabelText } = render(
      <CombinedContext.Provider value={combinedContextValueMock}>
        <MaintenanceDialog
          open={true}
          handleClose={handleClose}
          destTypeId={1}
          destId={'test'}
          jurisdictionName="Test Jurisdiction"
          destType="Test Type"
          updateRow={function (row: any): void {
            throw new Error('Function not implemented.')
          }}
          row={undefined}
        />
      </CombinedContext.Provider>
    )
    expect(getByText('Disable Traffic Request')).toBeInTheDocument()
    expect(
      getByRole('group', { name: 'Start date and time*' })
    ).toBeInTheDocument()
    expect(
      getByRole('group', { name: 'Reinstatement date and time*' })
    ).toBeInTheDocument()
    expect(getByTestId('message-select')).toBeInTheDocument()
    expect(
      getByRole('button', { name: 'Disable connection' })
    ).toBeInTheDocument()
  })
})
