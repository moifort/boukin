import Testing
import UIKit
@testable import Shiori

@MainActor
struct NavigationBarTouchesTests {
    private let page = NavigationBarTouches.Controller()
    private let stack: UINavigationController
    private var bar: UINavigationBar { stack.navigationBar }

    init() {
        stack = UINavigationController(rootViewController: page)
        page.loadViewIfNeeded()
        page.viewDidAppear(false)
    }

    @Test func aBarSentAwayLeavesItsTouchesToThePage() {
        page.passThrough = true
        #expect(!bar.isUserInteractionEnabled)

        // What the stack does as a transition ends.
        bar.isUserInteractionEnabled = true
        #expect(!bar.isUserInteractionEnabled)
    }

    @Test func aBarCalledBackTakesItsTouchesAgain() {
        page.passThrough = true
        page.passThrough = false
        #expect(bar.isUserInteractionEnabled)
    }

    @Test func thePageThatComesOverFindsABarThatAnswers() {
        page.passThrough = true
        page.viewWillDisappear(false)
        #expect(bar.isUserInteractionEnabled)
    }

    @Test func aPagePushedKeepsItsBackButton() {
        let pushed = NavigationBarTouches.Controller()
        stack.setViewControllers([page, pushed], animated: false)
        pushed.loadViewIfNeeded()
        pushed.viewDidAppear(false)
        pushed.passThrough = true
        #expect(bar.isUserInteractionEnabled)
    }

    @Test func aPageComingBackLeavesItsTouchesToThePageAgain() {
        page.passThrough = true
        page.viewWillDisappear(false)
        page.viewDidAppear(false)
        #expect(!bar.isUserInteractionEnabled)
    }

    @Test func aPageTakenAwayGivesTheBarItsTouchesBack() {
        page.passThrough = true
        stack.setViewControllers([], animated: false)
        NavigationBarTouches.dismantleUIViewController(page, coordinator: ())
        #expect(bar.isUserInteractionEnabled)
    }

    @Test func aSplitViewKeepsItsSidebarButton() {
        let column = NavigationBarTouches.Controller()
        let columnStack = UINavigationController(rootViewController: column)
        let split = UISplitViewController()
        // As a plain child: an iPhone folds the columns it is given into one.
        split.addChild(columnStack)
        column.loadViewIfNeeded()
        #expect(column.splitViewController === split)
        column.viewDidAppear(false)
        column.passThrough = true
        #expect(columnStack.navigationBar.isUserInteractionEnabled)
    }

    @Test func aBarTheStackHoldsForATransitionIsLeftAlone() {
        bar.isUserInteractionEnabled = false
        page.viewWillDisappear(false)
        #expect(!bar.isUserInteractionEnabled)
    }
}
