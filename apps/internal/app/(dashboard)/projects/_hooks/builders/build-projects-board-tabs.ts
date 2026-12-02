import type { ProjectsBoardTabsSectionProps } from '../../_components/projects-board/projects-board-tabs-section'
import type { ProjectsBoardNavigation } from '../use-projects-board-navigation'

type BuildTabsArgs = {
  initialTab: ProjectsBoardTabsSectionProps['initialTab']
  navigation: ProjectsBoardNavigation
  board: ProjectsBoardTabsSectionProps['board']
  drag: ProjectsBoardTabsSectionProps['drag']
  archive: ProjectsBoardTabsSectionProps['archive']
  drop: ProjectsBoardTabsSectionProps['drop']
  timeLogs: ProjectsBoardTabsSectionProps['timeLogs']
}

export function buildProjectsBoardTabs({
  initialTab,
  navigation,
  board,
  drag,
  archive,
  drop,
  timeLogs,
}: BuildTabsArgs): ProjectsBoardTabsSectionProps {
  return {
    initialTab,
    navigation,
    board,
    drag,
    archive,
    drop,
    timeLogs,
  }
}
