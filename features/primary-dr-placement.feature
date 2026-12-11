Feature: Primary and DR placement
  A planner loads a customer's offices and sees which data center metro
  should be the primary, with the lowest headcount-weighted round-trip
  latency, and which the disaster-recovery site, the best one far enough
  from the primary.

  Scenario: Load sample customer
    Given I open the planner
    When I click "Load sample customer"
    Then 12 offices are listed
    And a primary and a different DR site are recommended
    And the DR site is at least 250 miles from the primary
