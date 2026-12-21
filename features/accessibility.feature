Feature: Accessibility
  A planner who relies on assistive technology can read and operate the
  control panel.

  Scenario: The control panel with a customer loaded
    Given I open the planner
    When I click "Load sample customer"
    Then 12 offices are listed
    And the control panel has no accessibility violations
