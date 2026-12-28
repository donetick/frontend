// List actions can run while a detail pane is mounted, or just before it
// reopens. Patch the fields we know immediately: a refetch alone leaves the
// old values available for the editor's next whole-task save.
export function patchTaskDetail(client, id, fields) {
  const queryKey = ['chore', String(id)]
  client.cancelQueries({ queryKey, exact: true })
  client.setQueryData(queryKey, data =>
    data?.res ? { ...data, res: { ...data.res, ...fields } } : undefined,
  )
  client.invalidateQueries({ queryKey, exact: true })
}
