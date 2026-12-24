import type { Snapshot } from '../../data/sources/adapter'
import type { Perspective } from '../../state/useStore'

export type Reading = [term: string, text: string][]

const PROJECTS: Record<Perspective, Reading> = {
  constellation: [
    ['System', 'A project. Its core grows with its total.'],
    ['Ring', 'Time, clockwise. One bar per day, scaled to the project’s own best day.'],
    ['Lane', 'A page, or another category. Each point is one row.'],
    ['Stream', 'Traffic from a source. Wider means a larger share.'],
  ],
  timeline: [
    ['Bar', 'One day, on a calendar shared by all projects. Heights are scaled within each project.'],
    ['Lane', 'A page, or another category. Each point is one row.'],
    ['Opening', 'A day with no record. It is unknown, not zero.'],
  ],
  flow: [
    ['Left', 'Sources. Middle: projects. Right: pages.'],
    ['Stream', 'Width is the share of that project’s total.'],
    ['Point', 'One row on its way. Brighter means larger.'],
  ],
}

const capital = (text: string): string => text.replace(/^./, (c) => c.toUpperCase())

/** The legend of the current view, in the words of the source on screen. */
export function readingFor(perspective: Perspective, snapshot: Snapshot | undefined): Reading {
  if (!snapshot) return [...PROJECTS[perspective], ['Amber', 'A day far outside its weekday’s usual range.']]
  const { nouns, events } = snapshot.view
  const [entity] = nouns.entity
  const [event, eventMany] = nouns.event
  const point: Reading = events ? [['Point', `One ${event} by date, from the latest ones that were read.`]] : [['Points', `None. The ${eventMany} could not be read, so activity is unknown.`]]
  if (perspective === 'constellation') {
    return [
      ['System', `A ${entity}. Its core grows with ${nouns.size[1]}, on a logarithmic scale.`],
      ['Ring', `Wider with more ${nouns.reach[1]}.${events ? ` Its bars count ${eventMany} over time, on one scale for all.` : ''}`],
      ...point,
      ['Hub', `A ${nouns.category[0]}, with its ${nouns.entity[1]} around it.`],
      ['Stream', `Links a ${entity} to its main ${nouns.category[0]}. Once you select it, to all of them by share.`],
    ]
  }
  if (perspective === 'timeline') {
    return [
      ['Place', `The date a ${entity} was ${nouns.start}.`],
      ['Line', `Runs from then to its ${nouns.end}.`],
      ['Lane', capital(`one ${nouns.category[0]}, as deep as it needs to be.`)],
      ...point,
    ]
  }
  return [
    ['Left', `${capital(nouns.category[1])}. Right: ${nouns.entity[1]}.`],
    ['Stream', `Links a ${entity} to its main ${nouns.category[0]}. Once you select it, to all of them by share.`],
    ...point,
  ]
}
