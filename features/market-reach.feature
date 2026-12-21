Feature: Market reach
  A planner sees how many people live within a radius of the selected
  data center metros, and the round-trip latency that radius implies.

  @smoke
  Scenario: Opening the planner shows Dallas and its population reach
    Given I open the planner
    Then the only selected site is "Dallas"
    And the reach summary reads "9,086,915 people (2.7%) within 100 mi ≈ 2.4 ms RTT"
    And the reach is caveated with "Metro centroids, not facility addresses, so facility-level coverage is higher."

  Scenario: Widening the radius reaches more people
    Given I open the planner
    And I note the covered population
    When I widen the radius by one step
    Then the covered population is greater than before

  Scenario: The population data cannot be loaded
    Given the population data is missing
    When I open the planner without its data
    Then an alert reads "Could not load the population data. Reload the page to try again."
