type ProjectSheetDialogsProps = {
  unsavedChangesDialog: React.ReactNode
}

export function ProjectSheetDialogs({
  unsavedChangesDialog,
}: ProjectSheetDialogsProps) {
  return <>{unsavedChangesDialog}</>
}
