Feature: Site selection
  A planner chooses which data center metros count towards coverage,
  all at once or one at a time.

  Scenario: Selecting every US metro at once
    Given I open the planner
    And I note the covered population
    When I click "All US"
    Then 26 sites are selected
    And the covered population is greater than before

  Scenario: Clearing the selection
    Given I open the planner
    When I click "Clear"
    Then 0 sites are selected
    And the reach summary starts with "0 people (0.0%)"

  Scenario: Ticking a site adds it to the selection
    Given I open the planner
    And I note the covered population
    When I tick the site "Chicago"
    Then 2 sites are selected
    And the covered population is greater than before
