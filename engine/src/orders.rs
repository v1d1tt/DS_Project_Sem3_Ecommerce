//! Orders: the table of steps, the promise and the checks before an order.

use crate::catalog::{MAX_PRICE, MOST_PER_LINE};
use crate::types::{Address, Cart, Line, Order, Step, StepTime};

/// The number of the first order of a visitor. The made-up orders of the desk are
/// below it.
pub const FIRST_NUMBER: u32 = 10_482;
/// Numbers have five digits.
pub const LAST_NUMBER: u32 = 99_999;

/// No order costs this much: twenty of everything at the highest price is less. A
/// page cannot hold whole numbers from 2^53 on.
const MOST_TOTAL: u64 = 100_000_000_000_000;

/// Milliseconds of a day.
pub const DAY: i64 = 86_400_000;
/// Times outside 2000 to 2100 are a mistake.
const TIMES: std::ops::Range<i64> = 946_684_800_000..4_102_444_800_000;

/// The table: where an order can go from here.
pub fn next_steps(from: Step) -> &'static [Step] {
    match from {
        Step::Placed => &[Step::Packed, Step::Cancelled],
        Step::Packed => &[Step::Sent, Step::Cancelled],
        Step::Sent => &[Step::Arriving],
        Step::Arriving => &[Step::Delivered],
        Step::Delivered => &[Step::ReturnAsked],
        Step::ReturnAsked => &[Step::Returned, Step::Delivered],
        Step::Cancelled | Step::Returned => &[],
    }
}

fn step_name(step: Step) -> &'static str {
    match step {
        Step::Placed => "placed",
        Step::Packed => "packed",
        Step::Sent => "sent",
        Step::Arriving => "arriving",
        Step::Delivered => "delivered",
        Step::Cancelled => "cancelled",
        Step::ReturnAsked => "return asked",
        Step::Returned => "returned",
    }
}

/// Is this a time that a page can mean?
pub fn check_time(at: i64) -> Result<i64, String> {
    if TIMES.contains(&at) {
        Ok(at)
    } else {
        Err("The clock of this device looks wrong. Set the date and try again.".into())
    }
}

/// Pull a time into the possible years.
pub fn sane_time(at: i64) -> i64 {
    at.clamp(TIMES.start, TIMES.end - 1)
}

/// The day that is `days` working days after `at`, as the start of that day in UTC.
pub fn working_day(at: i64, days: u32) -> i64 {
    let mut day = at.div_euclid(DAY);
    // No delivery takes a year.
    let mut left = days.min(365);
    while left > 0 {
        day += 1;
        left -= u32::from(is_workday(day));
    }
    day * DAY
}

/// Monday to Friday, without six days of the year. The pages count the same way.
fn is_workday(day: i64) -> bool {
    // 1 January 1970, day 0, was a Thursday.
    let weekday = (day + 3).rem_euclid(7);
    // Days since 1 March, so a leap day is the last one. Until 2100 every fourth year has one.
    let closed = match ((day - 11_017) * 4 + 3).rem_euclid(1461) / 4 {
        // 4 July, Christmas Day and New Year's Day.
        125 | 299 | 306 => true,
        // Memorial Day, the last Monday in May. Labor Day, the first one in September.
        85..=91 | 184..=190 => weekday == 0,
        // Thanksgiving, the fourth Thursday in November.
        266..=272 => weekday == 3,
        _ => false,
    };
    weekday < 5 && !closed
}

/// Is this an email address, roughly: one @ and a dot after it?
fn is_email(text: &str) -> bool {
    let Some((name, host)) = text.split_once('@') else {
        return false;
    };
    let dot = host.rfind('.').is_some_and(|i| i > 0 && i + 1 < host.len());
    !name.is_empty() && dot && !host.contains('@') && !text.contains(char::is_whitespace)
}

/// Refuse a text that is much longer than what it is for.
pub fn check_length(what: &str, text: &str, most: usize) -> Result<(), String> {
    match text.trim().chars().count() {
        n if n > most => Err(format!(
            "{what} is too long. Use {most} characters or fewer."
        )),
        _ => Ok(()),
    }
}

/// Can we send something to this person? One sentence for each missing thing.
pub fn check_address(address: &Address, email: &str) -> Result<(), String> {
    let needed = [
        (&address.name, "Enter your full name."),
        (&address.line1, "Enter your street and house number."),
        (&address.city, "Enter your city."),
        (&address.postcode, "Enter your postcode."),
        (&address.country, "Choose your country."),
    ];
    for (value, sentence) in needed {
        if value.trim().is_empty() {
            return Err(sentence.into());
        }
    }
    if email.trim().is_empty() {
        return Err("Enter your email address.".into());
    }
    if !is_email(email.trim()) {
        return Err("Enter a complete email address, for example kim@example.com.".into());
    }
    let short = [
        ("Your name", &address.name),
        ("Your street", &address.line1),
        ("The second line of your address", &address.line2),
        ("Your city", &address.city),
        ("Your region", &address.region),
        ("Your postcode", &address.postcode),
        ("Your country", &address.country),
    ];
    for (what, text) in short {
        check_length(what, text, 100)?;
    }
    check_length("Your email address", email, 254)
}

/// "Y-10482" to 10482.
pub fn number_of(text: &str) -> Option<u32> {
    let digits = text.strip_prefix("Y-")?;
    let fine = digits.len() == 5 && digits.bytes().all(|b| b.is_ascii_digit());
    digits.parse().ok().filter(|_| fine)
}

impl Order {
    /// A new order for what can be sold in a cart. None when there is no way to
    /// deliver it.
    pub(crate) fn new(number: u32, at: i64, cart: Cart) -> Option<Self> {
        let delivery = cart.delivery.into_iter().find(|d| d.on)?;
        Some(Self {
            number: format!("Y-{number}"),
            at,
            step: Step::Placed,
            steps: vec![StepTime {
                step: Step::Placed,
                at,
            }],
            next: Vec::new(),
            lines: cart.lines.into_iter().filter(|l| l.qty > 0).collect(),
            list_total: cart.list_total,
            subtotal: cart.subtotal,
            // A code that did nothing does not belong on the bill.
            promo: cart.promo.filter(|_| cart.promo_problem.is_none()),
            delivery_price: cart.delivery_price,
            total: cart.total,
            promise: delivery.days.map(|days| working_day(at, days)),
            delivery,
            email: String::new(),
            address: Address::default(),
            note: String::new(),
            can_cancel: false,
            can_return: false,
            return_until: None,
            sample: false,
        })
    }

    /// Could this order have been made here? A saved text can hold anything, and
    /// the sums of the desk trust the numbers of an order.
    pub(crate) fn is_sound(&self) -> bool {
        let number = number_of(&self.number);
        let known = number.is_some_and(|n| (n < FIRST_NUMBER) == self.sample);
        let begins = self.steps.first().is_some_and(|s| s.step == Step::Placed);
        let follows = self
            .steps
            .windows(2)
            .all(|w| next_steps(w[0].step).contains(&w[1].step) && w[0].at <= w[1].at);
        let mut times = self.steps.iter().map(|s| s.at).chain(self.promise);
        let lines = self.lines.iter().all(|l| {
            (1..=MOST_PER_LINE).contains(&l.qty)
                && l.price <= MAX_PRICE
                && l.total == u64::from(l.price) * u64::from(l.qty)
        });
        let subtotal: u64 = self.lines.iter().map(|l| l.total).sum();
        let list = |l: &Line| u64::from(l.was.unwrap_or(l.price)) * u64::from(l.qty);
        let list_total: u64 = self.lines.iter().map(list).sum();
        let off = self.promo.as_ref().map_or(0, |p| p.amount);
        known
            && begins
            && follows
            && TIMES.contains(&self.at)
            && times.all(|t| TIMES.contains(&t))
            && !self.lines.is_empty()
            && lines
            && self.subtotal == subtotal
            && self.list_total == list_total
            && list_total.max(subtotal) < MOST_TOTAL
            && off <= subtotal
            && self.total == subtotal - off + u64::from(self.delivery_price)
    }

    /// The step it is at.
    pub(crate) fn last(&self) -> Step {
        self.steps.last().map_or(Step::Placed, |s| s.step)
    }

    /// The last moment for a return.
    fn returns_until(&self, returns_days: u32) -> Option<i64> {
        let delivered = self.steps.iter().find(|s| s.step == Step::Delivered)?;
        Some(delivered.at + i64::from(returns_days) * DAY)
    }

    /// Fill in what follows from the steps and the time.
    pub(crate) fn refresh(&mut self, now: i64, returns_days: u32) {
        self.step = self.last();
        self.return_until = self.returns_until(returns_days);
        let late = self.return_until.is_some_and(|end| now > end);
        self.next = next_steps(self.step).to_vec();
        self.next.retain(|s| *s != Step::ReturnAsked || !late);
        self.can_cancel = self.next.contains(&Step::Cancelled);
        self.can_return = self.next.contains(&Step::ReturnAsked);
    }

    /// Take a step, if the table allows it.
    pub(crate) fn go(&mut self, to: Step, at: i64, returns_days: u32) -> Result<(), String> {
        let from = self.last();
        if !next_steps(from).contains(&to) {
            return Err(format!(
                "This order is \u{201c}{}\u{201d}. It cannot become \u{201c}{}\u{201d}.",
                step_name(from),
                step_name(to)
            ));
        }
        let end = self.returns_until(returns_days);
        if to == Step::ReturnAsked && end.is_some_and(|end| at > end) {
            return Err(format!(
                "You can return an order within {returns_days} days of delivery."
            ));
        }
        // A clock that was set back does not turn the story around.
        let at = self.steps.last().map_or(at, |s| s.at.max(at));
        self.steps.push(StepTime { step: to, at });
        self.refresh(at, returns_days);
        Ok(())
    }

    /// Did the things leave the store for good?
    pub(crate) fn is_sold(&self) -> bool {
        !matches!(self.last(), Step::Cancelled | Step::Returned)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    const STEPS: [Step; 8] = [
        Step::Placed,
        Step::Packed,
        Step::Sent,
        Step::Arriving,
        Step::Delivered,
        Step::Cancelled,
        Step::ReturnAsked,
        Step::Returned,
    ];

    #[test]
    fn the_table_allows_exactly_these_pairs() {
        use Step::*;
        let allowed = [
            (Placed, Packed),
            (Placed, Cancelled),
            (Packed, Sent),
            (Packed, Cancelled),
            (Sent, Arriving),
            (Arriving, Delivered),
            (Delivered, ReturnAsked),
            (ReturnAsked, Returned),
            (ReturnAsked, Delivered),
        ];
        for from in STEPS {
            for to in STEPS {
                let want = allowed.contains(&(from, to));
                assert_eq!(next_steps(from).contains(&to), want, "{from:?} to {to:?}");
            }
        }
    }

    #[test]
    fn checks_email() {
        for good in ["a@b.co", "first.last+tag@mail.example.com"] {
            assert!(is_email(good), "{good}");
        }
        for bad in [
            "", "a", "a@b", "@b.co", "a@.co", "a@b.", "a@@b.co", "a@b@c.co", "a b@c.co",
        ] {
            assert!(!is_email(bad), "{bad}");
        }
    }

    #[test]
    fn reads_numbers() {
        assert_eq!(number_of("Y-10482"), Some(10_482));
        for bad in [
            "", "Y-", "Y-1048", "Y-104822", "Y-+1048", "X-10482", "y-10482",
        ] {
            assert_eq!(number_of(bad), None, "{bad}");
        }
    }

    #[test]
    fn a_weekend_does_not_count() {
        // 8 January 2027 is a Friday.
        let friday = 1_799_366_400_000;
        let days = |from: i64, n| (working_day(friday + from * DAY + 5, n) - friday) / DAY;
        assert_eq!([days(0, 0), days(0, 1), days(0, 5)], [0, 3, 7]);
        assert_eq!([days(1, 1), days(2, 1), days(3, 1)], [3, 3, 4]);
        assert_eq!([days(-1, 2), days(1, 5), days(0, 10)], [3, 7, 14]);
    }

    /// The reference walks through the calendar, one day at a time.
    #[test]
    fn six_days_a_year_do_not_count() {
        let (mut year, mut month, mut date) = (2000, 1, 1);
        for day in TIMES.start / DAY..TIMES.end / DAY {
            let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
            let length = match month {
                2 => 28 + i32::from(leap),
                4 | 6 | 9 | 11 => 30,
                _ => 31,
            };
            // 1 January 2000 was a Saturday.
            let weekday = (day - TIMES.start / DAY + 5) % 7;
            let closed = match month {
                1 => date == 1,
                5 => weekday == 0 && date + 7 > length,
                7 => date == 4,
                9 => weekday == 0 && date - 7 < 1,
                11 => weekday == 3 && date - 21 >= 1 && date - 28 < 1,
                12 => date == 25,
                _ => false,
            };
            assert_eq!(
                is_workday(day),
                weekday < 5 && !closed,
                "{year}-{month}-{date}"
            );
            date += 1;
            if date > length {
                (month, date) = (month + 1, 1);
            }
            if month > 12 {
                (year, month) = (year + 1, 1);
            }
        }
    }

    proptest! {
        /// The reference counts the working days in between.
        #[test]
        fn a_promise_is_a_workday_that_many_workdays_later(at in TIMES, days in 1u32..60) {
            let (first, last) = (at.div_euclid(DAY), working_day(at, days) / DAY);
            prop_assert!(is_workday(last));
            let between = (first + 1..=last).filter(|d| is_workday(*d)).count();
            prop_assert_eq!(between, days as usize);
        }
    }
}
