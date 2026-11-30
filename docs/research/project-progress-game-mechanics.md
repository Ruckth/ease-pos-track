# Project progress experiments

The milestone profiles and Project shop explored two ways to show progress from existing Tickets. Both remain product experiments.

## Milestone profiles

The prototype showed milestones per Project. Staff milestones counted resolved Tickets at 1, 5, 15 and 30. Customers saw a first-submission milestone and resolution milestones at 1, 3 and 10. The customer query stopped at the largest target. Before adopting milestones, check whether they recognize useful outcomes without rewarding duplicate submissions, splitting work, or closing Tickets early. Avoid rankings and streaks.

## Project shop

The café prototype linked each station change to a Ticket or a confirmed business event. A pickup counter showed scaffolding during work and became usable after a rollout confirmed availability. An incident marked the affected station until service recovered. A refactor changed the existing station in place. The same approach can represent a compact Project area or a repair shop.

- Apply Project and Ticket access before deriving station state or activity. Use an explicitly shared rollout for any outcome customers can see when the underlying Ticket is internal.
- Derive a snapshot from the latest authorized state. Keep each open incident attached to the station until it resolves, and show the current state after reconnecting.
- Deduplicate short animation cues by source event ID. Keep persistent status and Ticket links in HTML, and make the view usable with reduced motion.
- Start with static artwork and short CSS transitions. Evaluate one Rive prop on a phone if the scene needs more expressive motion.

Test whether staff and customers can tell what improved and reach the corresponding Ticket with motion off.
