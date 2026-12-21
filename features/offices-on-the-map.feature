Feature: Offices on the map
  A planner builds a customer by hand: clicking an empty spot on the map
  adds an office there, and clicking an office removes it.

  @smoke
  Scenario: Clicking the map adds an office
    Given I open the planner
    And 0 offices are listed
    When I click an empty spot on the map
    Then 1 offices are listed
    And a primary and a different DR site are recommended

  Scenario: Clicking an office removes it
    Given I open the planner
    And I click an empty spot on the map
    And 1 offices are listed
    When I click that spot again
    Then 0 offices are listed

  Scenario: Clear offices
    Given I open the planner
    And I click "Load sample customer"
    When I click "Clear offices"
    Then 0 offices are listed
    And no placement is recommended

  Scenario: Hovering an office shows its latency
    Given I open the planner
    And I click an empty spot on the map
    And 1 offices are listed
    When I hover that spot
    Then a tooltip names "Office 1" and shows its latency in ms
